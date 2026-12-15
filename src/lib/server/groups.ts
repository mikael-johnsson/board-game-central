import { and, count, eq, sql } from 'drizzle-orm';
import type { AppDb } from './db/client';
import { groupMembers, groups } from './db/schema';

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
