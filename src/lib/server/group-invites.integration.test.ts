import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { createDb, type AppDb } from './db/client';
import { groupInvites, groupMembers } from './db/schema';
import {
	acceptMembership, createGroup, getGroupForUser, GroupInviteError, inviteMemberByEmail,
	joinGroupByCode, leaveGroup, listGroupsForUser, listInvites, removeMember, revokeInvite,
	type GroupEmailSender
} from './groups';
import type { AuthOtpResponse, UserResponse } from '@supabase/supabase-js';

const url = process.env.BGC_TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
suite('group invitation lifecycle', () => {
	let db: AppDb;
	let close: () => Promise<void>;
	const owner = '41000000-0000-4000-8000-000000000001';
	const known = '41000000-0000-4000-8000-000000000002';
	const newUser = '41000000-0000-4000-8000-000000000003';
	const outsider = '41000000-0000-4000-8000-000000000004';
	let groupId: string;
	let inviteCode: string;
	const origin = 'https://preview.example.test';

	function admin(overrides: Partial<GroupEmailSender['auth']> = {}): GroupEmailSender {
		return { auth: {
			signInWithOtp: vi.fn(async (): Promise<AuthOtpResponse> => ({ data: { user: null, session: null }, error: null })),
			admin: { inviteUserByEmail: vi.fn(async (_email: string, options?: { redirectTo?: string }): Promise<UserResponse> => ({
				data: { user: { id: newUser, email: _email, invited_at: new Date().toISOString(), app_metadata: {}, user_metadata: {}, aud: 'authenticated', created_at: new Date().toISOString(), updated_at: new Date().toISOString(), is_anonymous: false, role: 'authenticated', identities: [] } },
				error: null
			})) },
			...overrides
		} } as unknown as GroupEmailSender;
	}

	beforeAll(async () => {
		if (!url) return;
		({ db, close } = createDb(url));
		await db.execute(sql`delete from group_members where user_id in (${owner}, ${known}, ${newUser}, ${outsider})`);
		await db.execute(sql`delete from group_invites where email in ('owner@example.test', 'known@example.test', 'new@example.test', 'outsider@example.test')`);
		await db.execute(sql`delete from group_invites where group_id in (select id from groups where name = 'Invite lifecycle test')`);
		await db.execute(sql`delete from group_members where group_id in (select id from groups where name = 'Invite lifecycle test')`);
		await db.execute(sql`delete from groups where name = 'Invite lifecycle test'`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${known}, ${newUser}, ${outsider})`);
		await db.execute(sql`insert into auth.users (id, email) values (${owner}, 'owner@example.test'), (${known}, 'known@example.test'), (${outsider}, 'outsider@example.test')`);
		const group = await createGroup(db, owner, 'Invite lifecycle test');
		groupId = group.id;
		inviteCode = group.inviteCode;
	});
	afterAll(async () => { if (url) await close(); });

	it('validates the owner and email-delivery configuration before writing anything', async () => {
		const email = 'invite@example.test';
		await expect(inviteMemberByEmail(db, admin(), known, groupId, email, origin)).rejects.toMatchObject({ code: 'owner_required' });
		await expect(inviteMemberByEmail(db, null, owner, groupId, email, origin)).rejects.toMatchObject({ code: 'email_not_sent' });
		expect(await db.select().from(groupInvites).where(eq(groupInvites.groupId, groupId))).toHaveLength(0);
	});

	it('sends and stores an existing-account invite, then exposes it to the invitee only', async () => {
		const client = admin();
		const result = await inviteMemberByEmail(db, client, owner, groupId, 'known@example.test', origin);
		expect(result).toEqual({ knownUser: true });
		expect(client.auth.signInWithOtp).toHaveBeenCalledWith({ email: 'known@example.test', options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/confirm?next=%2Fgroups` } });
		expect(client.auth.admin.inviteUserByEmail).not.toHaveBeenCalled();
		const [invite] = await db.select().from(groupInvites).where(eq(groupInvites.groupId, groupId));
		expect(invite.status).toBe('pending');
		expect((await getGroupForUser(db, known, groupId))?.status).toBe('pending');
		expect((await listGroupsForUser(db, known)).find((g) => g.id === groupId)?.pendingInvites).toBe(1);
		expect(await listGroupsForUser(db, outsider)).toEqual([]);
		expect(await listInvites(db, known, groupId)).toEqual([]);
		expect(await listInvites(db, owner, groupId)).toHaveLength(1);
	});

	it('can recover from an earlier pending invite and reports delivery failure without mutating state', async () => {
		const failing = admin({ signInWithOtp: vi.fn(async (): Promise<AuthOtpResponse> => ({ data: { user: null, session: null }, error: { name: 'AuthApiError', message: 'SMTP failed', status: 500 } as AuthOtpResponse['error'] })) });
		await expect(inviteMemberByEmail(db, failing, owner, groupId, 'known@example.test', origin)).rejects.toMatchObject({ code: 'email_not_sent' });
		expect((await getGroupForUser(db, known, groupId))?.status).toBe('pending');
		const accepted = await acceptMembership(db, known, groupId);
		expect(accepted.status).toBe('active');
		expect((await acceptMembership(db, known, groupId)).status).toBe('active');
		expect((await listGroupsForUser(db, known)).find((g) => g.id === groupId)?.pendingInvites).toBe(0);
		await expect(inviteMemberByEmail(db, admin(), owner, groupId, 'known@example.test', origin)).rejects.toMatchObject({ code: 'already_member' });
	});

	it('does not let a non-invitee accept or a member manage the owner', async () => {
		await expect(acceptMembership(db, outsider, groupId)).rejects.toThrow('No invitation');
		await expect(removeMember(db, owner, groupId, owner)).resolves.toBe('not_found');
		await expect(leaveGroup(db, owner, groupId)).rejects.toThrow('owner cannot leave');
		await expect(revokeInvite(db, known, groupId, '43000000-0000-4000-8000-000000000001')).resolves.toBe('not_found');
		expect((await getGroupForUser(db, known, groupId))?.status).toBe('active');
	});

	it('revokes an existing-account invite without leaving a membership the invitee can accept', async () => {
		await inviteMemberByEmail(db, admin(), owner, groupId, 'outsider@example.test', origin);
		const [invite] = await db.select().from(groupInvites).where(sql`group_id = ${groupId} and email = 'outsider@example.test'`);
		expect(await revokeInvite(db, owner, groupId, invite.id)).toBe('revoked');
		expect(await getGroupForUser(db, outsider, groupId)).toBeNull();
		await expect(acceptMembership(db, outsider, groupId)).rejects.toThrow();
		expect((await listInvites(db, owner, groupId)).find((x) => x.id === invite.id)?.status).toBe('revoked');
	});

	it('invites a new account with a generated invite verification link and keeps the token server-side', async () => {
		const client = admin();
		const result = await inviteMemberByEmail(db, client, owner, groupId, 'new@example.test', origin);
		expect(result.knownUser).toBe(false);
		expect(client.auth.admin.inviteUserByEmail).toHaveBeenCalledWith('new@example.test', { redirectTo: `${origin}/auth/confirm?next=%2Fgroups` });
		expect(client.auth.signInWithOtp).not.toHaveBeenCalled();
		await db.execute(sql`insert into auth.users (id, email) values (${newUser}, 'new@example.test')`);
		expect((await getGroupForUser(db, newUser, groupId))?.status).toBe('pending');
		expect(await acceptMembership(db, newUser, groupId)).toMatchObject({ status: 'active' });
		expect((await listMembersStatus(db, groupId)).find((row) => row.user_id === newUser)?.status).toBe('active');
	});

	it('removes a member without touching ownership or other members', async () => {
		expect(await removeMember(db, owner, groupId, newUser)).toBe('removed');
		expect((await db.select().from(groupMembers).where(eq(groupMembers.userId, newUser))).length).toBe(0);
		expect((await db.select().from(groupMembers).where(eq(groupMembers.userId, owner))).length).toBe(1);
		expect(await removeMember(db, owner, groupId, newUser)).toBe('not_found');
	});

	it('keeps invite-code joining and accepting an invite consistent', async () => {
		await inviteMemberByEmail(db, admin(), owner, groupId, 'outsider@example.test', origin);
		expect((await joinGroupByCode(db, outsider, inviteCode)).id).toBe(groupId);
		const rows = await db.select().from(groupInvites).where(sql`group_id = ${groupId} and email = 'outsider@example.test'`);
		expect(rows[0].status).toBe('accepted');
	});

	it('rejects non-owner direct database changes under RLS', async () => {
		const [invite] = await db.select().from(groupInvites).where(sql`group_id = ${groupId} and email = 'outsider@example.test'`);
		const outsiderChange = await db.transaction(async (tx) => {
			await tx.execute(sql`set local role authenticated`);
			await tx.execute(sql`select set_config('request.jwt.claim.sub', ${outsider}, true)`);
			return tx.update(groupInvites).set({ status: 'pending' }).where(eq(groupInvites.id, invite.id)).returning({ id: groupInvites.id });
		});
		expect(outsiderChange).toHaveLength(0);
	});
});

async function listMembersStatus(db: AppDb, groupId: string) {
	return db.select({ user_id: groupMembers.userId, status: groupMembers.status }).from(groupMembers).where(eq(groupMembers.groupId, groupId));
}
