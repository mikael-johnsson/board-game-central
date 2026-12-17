import { and, asc, count, eq, sql } from 'drizzle-orm';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppDb } from './db/client';
import { listProfiles } from './profiles';
import { groupInvites, groupMembers, groups } from './db/schema';

export type GroupEmailSender = Pick<SupabaseClient, 'auth'>;

export type GroupSummary = {
	id: string;
	name: string;
	ownerId: string;
	inviteCode: string;
	createdAt: Date;
	memberCount: number;
	role: 'owner' | 'member';
	pendingInvites: number;
};

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 8;

/**
 * Invite codes avoid ambiguous characters (no I/L/O/0/1) so a code read aloud
 * at the table can be typed without guessing.
 */
export function generateInviteCode(random: Uint8Array = crypto.getRandomValues(new Uint8Array(INVITE_CODE_LENGTH))): string {
	let code = '';
	for (const byte of random) {
		code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
	}
	return code;
}

async function inviteCodeTaken(db: AppDb, code: string): Promise<boolean> {
	const [row] = await db
		.select({ one: count() })
		.from(groups)
		.where(eq(groups.inviteCode, code));
	return Number(row?.one ?? 0) > 0;
}

async function uniqueInviteCode(db: AppDb): Promise<string> {
	for (let attempt = 0; attempt < 5; attempt++) {
		const code = generateInviteCode();
		if (!(await inviteCodeTaken(db, code))) return code;
	}
	// 31^8 ≈ 8×10^11 codes; five collisions in a row is a DB problem, not chance.
	throw new Error('Could not generate a unique invite code. Try again.');
}

/**
 * Groups the user is an active member of. The direct connection bypasses RLS,
 * so membership is filtered in the query itself.
 */
export async function listGroupsForUser(db: AppDb, userId: string): Promise<GroupSummary[]> {
	const rows = await db
		.select({
			id: groups.id,
			name: groups.name,
			ownerId: groups.ownerId,
			inviteCode: groups.inviteCode,
			createdAt: groups.createdAt,
			role: groupMembers.role,
			memberCount: sql<number>`(
				select count(*)::int from group_members m2
				where m2.group_id = ${groups.id} and m2.status = 'active'
			)`,
			pendingInvites: sql<number>`(
				select count(*)::int from group_invites i
				where i.group_id = ${groups.id} and i.status = 'pending'
					and i.email = lower(btrim((select u.email from auth.users u where u.id = ${userId})))
			)`
		})
		.from(groups)
		.innerJoin(
			groupMembers,
			and(eq(groupMembers.groupId, groups.id), eq(groupMembers.userId, userId))
		)
		.leftJoin(
			groupInvites,
			sql`${groupInvites.groupId} = ${groups.id} and ${groupInvites.status} = 'pending' and ${groupInvites.email} = lower(btrim((select u.email from auth.users u where u.id = ${userId})))`
		)
		.where(sql`${groupMembers.status} = 'active' or (${groupMembers.status} = 'pending' and ${groupInvites.id} is not null)`)
		.orderBy(groups.createdAt);

	return rows.map((row) => ({
		...row,
		memberCount: Number(row.memberCount),
		pendingInvites: Number(row.pendingInvites)
	}));
}

/**
 * Creates the group and the owner's membership in one transaction so a failure
 * can never leave a group with no members.
 */
export async function createGroup(
	db: AppDb,
	userId: string,
	name: string
): Promise<{ id: string; inviteCode: string }> {
	const inviteCode = await uniqueInviteCode(db);

	return db.transaction(async (tx) => {
		const [group] = await tx
			.insert(groups)
			.values({ name, ownerId: userId, inviteCode })
			.returning({ id: groups.id, inviteCode: groups.inviteCode });

		await tx.insert(groupMembers).values({
			groupId: group.id,
			userId,
			role: 'owner',
			status: 'active'
		});

		return group;
	});
}

export type GroupMembership = {
	groupId: string;
	name: string;
	ownerId: string;
	inviteCode: string;
	createdAt: Date;
	role: 'owner' | 'member';
	status: 'pending' | 'active';
};

/** Group plus the caller's own membership. Null when the user has no relationship to it. */
export async function getGroupForUser(
	db: AppDb,
	userId: string,
	groupId: string
): Promise<GroupMembership | null> {
	const [row] = await db
		.select({
			groupId: groups.id,
			name: groups.name,
			ownerId: groups.ownerId,
			inviteCode: groups.inviteCode,
			createdAt: groups.createdAt,
			role: groupMembers.role,
			status: groupMembers.status
		})
		.from(groups)
		.innerJoin(groupMembers, eq(groupMembers.groupId, groups.id))
		.where(and(eq(groups.id, groupId), eq(groupMembers.userId, userId)))
		.limit(1);
	if (row && row.status === 'active') return row;
	const [invite] = await db.execute<{ name: string; owner_id: string; invite_code: string; created_at: Date; email: string }>(sql`
		select g.name, g.owner_id, g.invite_code, g.created_at, i.email
		from groups g join group_invites i on i.group_id = g.id
		where g.id = ${groupId} and i.status = 'pending'
			and i.email = (select lower(btrim(email)) from auth.users where id = ${userId})
		limit 1
	`);
	return invite ? {
		groupId,
		name: invite.name,
		ownerId: invite.owner_id,
		inviteCode: invite.invite_code,
		createdAt: new Date(invite.created_at),
		role: 'member' as const,
		status: 'pending' as const
	} : null;
}

export type GroupMember = {
	userId: string;
	email: string | null;
	username?: string | null;
	role: 'owner' | 'member';
	status: 'pending' | 'active';
	joinedAt: Date;
};

/** Members with account emails, resolved from auth.users (read-only lookup). */
export async function listMembers(db: AppDb, groupId: string): Promise<GroupMember[]> {
	const result = await db.execute<{ user_id: string; email: string | null; role: string; status: string; joined_at: Date }>(sql`
		select m.user_id, u.email, m.role, m.status, m.joined_at
		from group_members m
		left join auth.users u on u.id = m.user_id
		where m.group_id = ${groupId}
		order by case m.role when 'owner' then 0 else 1 end, m.joined_at
	`);
	const usernames = await listProfiles(db, result.map((row) => row.user_id));
	return result.map((row) => ({
		userId: row.user_id,
		email: row.email,
		username: usernames.get(row.user_id) ?? null,
		role: row.role as GroupMember['role'],
		status: row.status as GroupMember['status'],
		joinedAt: new Date(row.joined_at)
	}));
}

export type PendingInvite = {
	id: string;
	email: string;
	status: 'pending' | 'accepted' | 'revoked';
	createdAt: Date;
};

/** Owner-only email invitation history; active members cannot list other invitees. */
export async function listInvites(db: AppDb, ownerId: string, groupId: string): Promise<PendingInvite[]> {
	const rows = await db
		.select({
			id: groupInvites.id,
			email: groupInvites.email,
			status: groupInvites.status,
			createdAt: groupInvites.createdAt
		})
		.from(groupInvites)
		.innerJoin(groups, eq(groups.id, groupInvites.groupId))
		.where(and(eq(groupInvites.groupId, groupId), eq(groups.ownerId, ownerId)))
		.orderBy(asc(groupInvites.createdAt), asc(groupInvites.id));
	return rows;
}

export type GroupInviteErrorCode =
	| 'owner_required'
	| 'already_member'
	| 'email_not_sent';

/** The owner can report failures without turning Supabase messages into an email oracle. */
export class GroupInviteError extends Error {
	constructor(readonly code: GroupInviteErrorCode, message: string) {
		super(message);
		this.name = 'GroupInviteError';
	}
}

/**
 * Sends the invitation email through Supabase's server-only admin API, then stores
 * the invite and pending membership. Existing accounts receive a magic-link email;
 * new accounts receive Supabase's invitation template.
 */
export async function inviteMemberByEmail(
	db: AppDb,
	admin: GroupEmailSender | null,
	ownerId: string,
	groupId: string,
	email: string,
	appOrigin: string
): Promise<{ knownUser: boolean }> {
	const [group] = await db
		.select({ ownerId: groups.ownerId, name: groups.name })
		.from(groups)
		.where(eq(groups.id, groupId))
		.limit(1);
	if (!group || group.ownerId !== ownerId) {
		throw new GroupInviteError('owner_required', 'Only the group owner can invite members.');
	}
	if (!admin) {
		throw new GroupInviteError('email_not_sent', 'Email invitations are not configured. You can still share the invite code.');
	}
	const [existing] = await db.execute<{ id: string }>(sql`
		select u.id from auth.users u join group_members m on m.user_id = u.id
		where m.group_id = ${groupId} and m.status = 'active' and lower(btrim(u.email)) = ${email}
		limit 1
	`);
	if (existing) {
		throw new GroupInviteError('already_member', 'That player is already a member of this group.');
	}
	const [known] = await db.execute<{ id: string }>(sql`
		select id from auth.users where lower(btrim(email)) = ${email} limit 1
	`);
	// The next page is fixed on this origin. Verification returns here and can only accept the caller's email.
	const redirectTo = `${appOrigin}/auth/confirm?next=${encodeURIComponent('/groups')}`;
	let deliveryError = false;
	let userId: string | null = known?.id ?? null;
	try {
		if (userId) {
			const { error } = await admin.auth.signInWithOtp({
				email,
				options: { shouldCreateUser: false, emailRedirectTo: redirectTo }
			});
			deliveryError = Boolean(error);
		} else {
			// Supabase creates the account and sends its invitation email in one call.
			const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
			if (error || !data?.user?.id) deliveryError = true;
			else userId = data.user.id;
		}
	} catch {
		deliveryError = true;
	}
	if (deliveryError || !userId) {
		throw new GroupInviteError('email_not_sent', 'The invitation email could not be sent. Try again or share the invite code.');
	}

	try {
		await db.transaction(async (tx) => {
			const [invite] = await tx
				.insert(groupInvites)
				.values({ groupId, email, invitedBy: ownerId, status: 'pending' })
				.onConflictDoUpdate({
					target: [groupInvites.groupId, groupInvites.email],
					set: { status: 'pending', invitedBy: ownerId, createdAt: new Date() }
				})
				.returning({ id: groupInvites.id });
			await tx
				.insert(groupMembers)
				.values({ groupId, userId, role: 'member', status: 'pending' })
				.onConflictDoUpdate({
					target: [groupMembers.groupId, groupMembers.userId],
					set: { status: 'pending' },
					where: sql`${groupMembers.role} <> 'owner' and ${groupMembers.status} <> 'active'`
				});
			await tx.execute(sql`
				update group_invites set status = 'pending', invited_by = ${ownerId}, created_at = now()
				where id = ${invite.id}
			`);
		});
	} catch (err) {
		// Only the newly-created invitee may be removed here, not a pre-existing account.
		if (!known) {
			try {
				await db.execute(sql`delete from group_members where group_id = ${groupId} and user_id = ${userId} and status = 'pending'`);
				await db.execute(sql`delete from group_invites where group_id = ${groupId} and email = ${email} and status = 'pending'`);
			} catch {
				console.error('[groups] invite cleanup failed after email delivery');
			}
		}
		console.error('[groups] invitation storage failed:', (err as Error).message);
		throw new GroupInviteError('email_not_sent', 'The invitation could not be saved after sending. Contact the owner before trying again.');
	}
	return { knownUser: Boolean(known) };
}

/** Accepts only the caller's pending membership; a repeat is a successful no-op. */
export async function acceptMembership(db: AppDb, userId: string, groupId: string): Promise<{ status: 'active'; name: string }> {
	const [result] = await db.execute<{ name: string; owner_id: string; status: string }>(sql`
		select g.name, g.owner_id, m.status from groups g
		join group_members m on m.group_id = g.id and m.user_id = ${userId}
		where g.id = ${groupId} limit 1
	`);
	if (!result) throw new Error('No invitation for this group was found for your account.');
	if (result.status !== 'active' && result.status !== 'pending') throw new Error('This invitation is no longer available.');
	if (result.status === 'pending') {
		const accepted = await db.transaction(async (tx) => {
			const [invite] = await tx.execute<{ email: string }>(sql`
				select i.email from group_invites i
				where i.group_id = ${groupId} and i.status = 'pending'
					and i.email = (select lower(btrim(u.email)) from auth.users u where u.id = ${userId})
				limit 1
			`);
			if (!invite) return false;
			await tx.execute(sql`update group_invites set status = 'accepted' where group_id = ${groupId} and lower(email) = ${invite.email} and status = 'pending'`);
			await tx.execute(sql`update group_members set status = 'active' where group_id = ${groupId} and user_id = ${userId} and role = 'member' and status = 'pending'`);
			return true;
		});
		if (!accepted) throw new Error('This invitation is no longer available.');
	}
	return { status: 'active', name: result.name };
}

/** Revokes one pending invite for the owner and its matching pending membership, if any. */
export async function revokeInvite(db: AppDb, ownerId: string, groupId: string, inviteId: string): Promise<'revoked' | 'not_found'> {
	const [invite] = await db
		.select({ email: groupInvites.email })
		.from(groupInvites)
		.innerJoin(groups, eq(groups.id, groupInvites.groupId))
		.where(and(eq(groupInvites.id, inviteId), eq(groupInvites.groupId, groupId), eq(groups.ownerId, ownerId), eq(groupInvites.status, 'pending')))
		.limit(1);
	if (!invite) return 'not_found';
	await db.transaction(async (tx) => {
		await tx.execute(sql`update group_invites set status = 'revoked' where id = ${inviteId} and status = 'pending'`);
		await tx.execute(sql`delete from group_members where group_id = ${groupId} and status = 'pending' and user_id in (select id from auth.users where lower(btrim(email)) = ${invite.email}) and role <> 'owner'`);
	});
	return 'revoked';
}

/** Removes a non-owner member, and ends any outstanding email invite for that member. */
export async function removeMember(db: AppDb, ownerId: string, groupId: string, memberUserId: string): Promise<'removed' | 'not_found'> {
	const [member] = await db.execute<{ id: string; email: string | null }>(sql`
		select m.id, u.email from group_members m join groups g on g.id = m.group_id
		left join auth.users u on u.id = m.user_id
		where m.group_id = ${groupId} and m.user_id = ${memberUserId} and g.owner_id = ${ownerId}
			and m.role <> 'owner' and m.user_id <> g.owner_id
		limit 1
	`);
	if (!member) return 'not_found';
	await db.transaction(async (tx) => {
		await tx.execute(sql`delete from group_members where id = ${member.id} and role <> 'owner' and user_id <> ${ownerId}`);
		if (member.email) {
			await tx.execute(sql`update group_invites set status = 'revoked' where group_id = ${groupId} and lower(email) = ${member.email.toLocaleLowerCase('en')} and status = 'pending'`);
		}
	});
	return 'removed';
}

/** Joins with an invite code: typed deliberately, so membership becomes active. */
export async function joinGroupByCode(db: AppDb, userId: string, inviteCode: string): Promise<{ id: string; name: string }> {
	const [group] = await db
		.select({ id: groups.id, name: groups.name })
		.from(groups)
		.where(eq(groups.inviteCode, inviteCode.trim().toUpperCase()))
		.limit(1);
	if (!group) throw new Error('No group matches that invite code.');
	await db.transaction(async (tx) => {
		await tx.execute(sql`
			insert into group_members (group_id, user_id, role, status) values (${group.id}, ${userId}, 'member', 'active')
			on conflict (group_id, user_id) do update set status = 'active'
		`);
		await tx.execute(sql`update group_invites set status = 'accepted' where group_id = ${group.id} and lower(email) = (select lower(btrim(email)) from auth.users where id = ${userId}) and status = 'pending'`);
	});
	return group;
}

/** A member (never the owner) leaves the group. Owner transfer is out of scope. */
export async function leaveGroup(db: AppDb, userId: string, groupId: string): Promise<void> {
	const [group] = await db
		.select({ ownerId: groups.ownerId })
		.from(groups)
		.where(eq(groups.id, groupId))
		.limit(1);
	if (!group) throw new Error('Group not found.');
	if (group.ownerId === userId) throw new Error('The owner cannot leave their own group.');
	await db
		.delete(groupMembers)
		.where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
}
