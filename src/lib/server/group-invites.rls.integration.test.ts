import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { createDb, type AppDb } from './db/client';
import { groupInvites, groupMembers, groups } from './db/schema';
import { createGroup, inviteMemberByEmail } from './groups';

const url = process.env.BGC_TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
suite('group invitation RLS', () => {
	let db: AppDb;
	let close: () => Promise<void>;
	const owner = '44000000-0000-4000-8000-000000000001';
	const member = '44000000-0000-4000-8000-000000000002';
	const pending = '44000000-0000-4000-8000-000000000003';
	let groupId: string;

	beforeAll(async () => {
		if (!url) return;
		({ db, close } = createDb(url));
		await db.execute(sql`delete from group_members where user_id in (${owner}, ${member}, ${pending})`);
		await db.execute(sql`delete from group_invites where email in ('rls-owner@example.test','rls-member@example.test','rls-pending@example.test')`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${member}, ${pending})`);
		await db.execute(sql`insert into auth.users (id, email) values (${owner}, 'rls-owner@example.test'), (${member}, 'rls-member@example.test'), (${pending}, 'rls-pending@example.test')`);
		groupId = (await createGroup(db, owner, 'RLS invite test')).id;
		await db.insert(groupMembers).values({ groupId, userId: member, status: 'active' });
		await db.insert(groupInvites).values({ groupId, email: 'rls-pending@example.test', invitedBy: owner });
		await db.insert(groupMembers).values({ groupId, userId: pending, status: 'pending' });
	});
	afterAll(async () => { if (url) await close(); });

	async function as<T>(userId: string, fn: (tx: Parameters<Parameters<AppDb['transaction']>[0]>[0]) => Promise<T>): Promise<T> {
		return db.transaction(async (tx) => {
			await tx.execute(sql`set local role authenticated`);
			await tx.execute(sql`select set_config('request.jwt.claim.sub', ${userId}, true)`);
			return fn(tx);
		});
	}

	it('lets only the owner read or revoke invitation rows', async () => {
		expect((await as(owner, (tx) => tx.select().from(groupInvites).where(eq(groupInvites.groupId, groupId)))).length).toBe(1);
		expect(await as(member, (tx) => tx.select().from(groupInvites).where(eq(groupInvites.groupId, groupId)))).toEqual([]);
		expect(await as(pending, (tx) => tx.select().from(groupInvites).where(eq(groupInvites.groupId, groupId)))).toEqual([]);
		expect(await as(member, (tx) => tx.update(groupInvites).set({ status: 'accepted' }).where(eq(groupInvites.groupId, groupId)).returning({ id: groupInvites.id }))).toEqual([]);
		expect(await as(member, (tx) => tx.delete(groupInvites).where(eq(groupInvites.groupId, groupId)).returning({ id: groupInvites.id }))).toEqual([]);
	});

	it('lets an active member see the group and co-members without exposing other memberships', async () => {
		expect(await as(member, (tx) => tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId)))).toHaveLength(1);
		expect(await as(member, (tx) => tx.select({ id: groupMembers.id }).from(groupMembers).where(eq(groupMembers.groupId, groupId)))).toHaveLength(3);
		expect(await as(pending, (tx) => tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId)))).toEqual([]);
	});

	it('lets a pending member accept only their own invite, and does not let a member promote themselves', async () => {
		expect(await as(member, (tx) => tx.update(groupMembers).set({ role: 'owner' }).where(eq(groupMembers.userId, member)).returning({ id: groupMembers.id }))).toEqual([]);
		expect(await as(pending, (tx) => tx.update(groupMembers).set({ status: 'active' }).where(eq(groupMembers.userId, pending)).returning({ id: groupMembers.id }))).toEqual([]);
		expect((await as(pending, (tx) => tx.select({ status: groupMembers.status }).from(groupMembers).where(eq(groupMembers.userId, pending))))[0]?.status).toBe('pending');
	});

	it('keeps owners from removing themselves and blocks non-owner removals', async () => {
		expect(await as(owner, (tx) => tx.delete(groupMembers).where(eq(groupMembers.userId, owner)).returning({ id: groupMembers.id }))).toEqual([]);
		expect(await as(member, (tx) => tx.delete(groupMembers).where(eq(groupMembers.userId, pending)).returning({ id: groupMembers.id }))).toEqual([]);
		const removed = await as(owner, (tx) => tx.delete(groupMembers).where(eq(groupMembers.userId, pending)).returning({ id: groupMembers.id }));
		expect(removed).toHaveLength(1);
	});
});
