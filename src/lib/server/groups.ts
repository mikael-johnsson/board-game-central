import { and, asc, count, eq, sql } from 'drizzle-orm';
import type { AppDb } from './db/client';
import { groupInvites, groupMembers, groups } from './db/schema';

export type GroupSummary = {
	id: string;
	name: string;
	ownerId: string;
	inviteCode: string;
	createdAt: Date;
	memberCount: number;
	role: 'owner' | 'member';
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
			)`
		})
		.from(groups)
		.innerJoin(
			groupMembers,
			and(eq(groupMembers.groupId, groups.id), eq(groupMembers.userId, userId), eq(groupMembers.status, 'active'))
		)
		.orderBy(groups.createdAt);

	return rows.map((row) => ({
		...row,
		memberCount: Number(row.memberCount)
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
	return row ?? null;
}

export type GroupMember = {
	userId: string;
	email: string | null;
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
	return result.map((row) => ({
		userId: row.user_id,
		email: row.email,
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

export async function listInvites(db: AppDb, groupId: string): Promise<PendingInvite[]> {
	const rows = await db
		.select({
			id: groupInvites.id,
			email: groupInvites.email,
			status: groupInvites.status,
			createdAt: groupInvites.createdAt
		})
		.from(groupInvites)
		.where(and(eq(groupInvites.groupId, groupId), eq(groupInvites.status, 'pending')))
		.orderBy(asc(groupInvites.createdAt));
	return rows.map((row) => ({ ...row, status: row.status as PendingInvite['status'] }));
}

/**
 * Invites by email. Records the invite row; when the email belongs to an
 * existing account, also creates a pending membership so the invitee sees the
 * group with an Accept banner. The direct connection bypasses RLS, so owner
 * checks happen here.
 */
export async function inviteMemberByEmail(
	db: AppDb,
	ownerId: string,
	groupId: string,
	email: string
): Promise<{ knownUser: boolean }> {
	const [group] = await db
		.select({ ownerId: groups.ownerId })
		.from(groups)
		.where(eq(groups.id, groupId))
		.limit(1);
	if (!group || group.ownerId !== ownerId) {
		throw new Error('Only the group owner can invite members.');
	}

	await db
		.insert(groupInvites)
		.values({ groupId, email, invitedBy: ownerId, status: 'pending' })
		.onConflictDoUpdate({
			target: [groupInvites.groupId, groupInvites.email],
			set: { status: 'pending' }
		});

	const invited = await db.execute<{ id: string }>(sql`
		select id from auth.users where email = ${email} limit 1
	`);
	const invitedUser = invited[0];
	if (invitedUser) {
		await db
			.insert(groupMembers)
			.values({ groupId, userId: invitedUser.id, role: 'member', status: 'pending' })
			.onConflictDoNothing({ target: [groupMembers.groupId, groupMembers.userId] });
	}
	return { knownUser: Boolean(invitedUser) };
}

/** Accepts the caller's pending membership and marks the matching invite accepted. */
export async function acceptMembership(db: AppDb, userId: string, groupId: string): Promise<void> {
	const [membership] = await db
		.select({ id: groupMembers.id })
		.from(groupMembers)
		.where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId), eq(groupMembers.status, 'pending')))
		.limit(1);
	if (!membership) throw new Error('No pending invitation for this group.');

	await db
		.update(groupMembers)
		.set({ status: 'active' })
		.where(eq(groupMembers.id, membership.id));

	const emailResult = await db.execute<{ email: string | null }>(sql`
		select email from auth.users where id = ${userId} limit 1
	`);
	const email = emailResult[0]?.email;
	if (email) {
		await db
			.update(groupInvites)
			.set({ status: 'accepted' })
			.where(and(eq(groupInvites.groupId, groupId), eq(groupInvites.email, email)));
	}
}

/** Joins with an invite code: typed deliberately, so membership becomes active. */
export async function joinGroupByCode(
	db: AppDb,
	userId: string,
	inviteCode: string
): Promise<{ id: string; name: string }> {
	const [group] = await db
		.select({ id: groups.id, name: groups.name })
		.from(groups)
		.where(eq(groups.inviteCode, inviteCode.trim().toUpperCase()))
		.limit(1);
	if (!group) throw new Error('No group matches that invite code.');

	await db
		.insert(groupMembers)
		.values({ groupId: group.id, userId, role: 'member', status: 'active' })
		.onConflictDoUpdate({
			target: [groupMembers.groupId, groupMembers.userId],
			set: { status: 'active' }
		});

	const emailResult = await db.execute<{ email: string | null }>(sql`
		select email from auth.users where id = ${userId} limit 1
	`);
	const email = emailResult[0]?.email;
	if (email) {
		await db
			.update(groupInvites)
			.set({ status: 'accepted' })
			.where(and(eq(groupInvites.groupId, group.id), eq(groupInvites.email, email)));
	}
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
	if (group.ownerId === userId) {
		throw new Error('The owner cannot leave their own group.');
	}
	await db
		.delete(groupMembers)
		.where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
}
