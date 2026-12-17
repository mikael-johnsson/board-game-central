import { eq, sql } from 'drizzle-orm';
import { plays, playResults } from './db/schema';
import type { AppDb } from './db/client';
import { listProfiles } from './profiles';

/** A row in a single group's standings; it is never persisted. */
export type StandingRow = {
	userId: string;
	email: string | null;
	username?: string | null;
	plays: number;
	wins: number;
	winRate: number;
	secondPlaces: number;
	currentStreak: number;
};

/** The minimal shape needed to derive standings. Input order does not matter. */
export type StandingPlay = {
	playedAt: Date;
	createdAt: Date;
	id: string;
	results: { userId: string; placement: number }[];
};

export type StandingMember = { userId: string; email: string | null; username?: string | null; status: 'active' | 'pending' };

/**
 * Read only active memberships first and derive the rows on every load. The direct
 * connection bypasses RLS, so the viewer must be an active member of this exact group.
 */
export async function listGroupStandings(db: AppDb, viewerId: string, groupId: string): Promise<StandingRow[]> {
	return db.transaction(async (tx) => {
		// Serialize the membership read and play read at one database snapshot. A concurrent
		// member removal cannot make this load read plays before it, then members after it.
		const access = await tx.execute<{ user_id: string; email: string | null }>(sql`select m.user_id, u.email
			from group_members viewer
			join group_members m on m.group_id = viewer.group_id and m.status = 'active'
			left join auth.users u on u.id = m.user_id
			where viewer.group_id = ${groupId} and viewer.user_id = ${viewerId} and viewer.status = 'active'
			order by m.user_id`);
		if (access.length === 0) return [];
		const gameNightRows = await tx.select({ id: plays.id, playedAt: plays.playedAt, createdAt: plays.createdAt })
			.from(plays).where(sql`${plays.groupId} = ${groupId}`).orderBy(plays.playedAt, plays.createdAt, plays.id);
		const resultRows = gameNightRows.length === 0 ? [] : await tx.select({ playId: playResults.playId, userId: playResults.userId, placement: playResults.placement })
			.from(playResults).innerJoin(plays, eq(playResults.playId, plays.id)).where(eq(plays.groupId, groupId)).orderBy(playResults.placement, playResults.id);
		const usernames = await listProfiles(tx, access.map((row) => row.user_id));
		const members = access.map((row): StandingMember => ({ userId: row.user_id, email: row.email, username: usernames.get(row.user_id) ?? null, status: 'active' }));
		const results = new Map<string, { userId: string; placement: number }[]>();
		for (const row of resultRows) results.set(row.playId, [...(results.get(row.playId) ?? []), { userId: row.userId, placement: row.placement }]);
		return calculateStandings(members, gameNightRows.map((play) => ({ ...play, results: results.get(play.id) ?? [] })));
	});
}

/**
 * Wins and seconds are derived from placements, not the stored is_win flag. All plays
 * share one oldest-to-newest order, so ties on a date have a stable sequence.
 */
export function calculateStandings(members: readonly StandingMember[], plays: readonly StandingPlay[]): StandingRow[] {
	const byPlayer = new Map<string, StandingRow>();
	for (const member of members) {
		if (member.status !== 'active') continue;
		byPlayer.set(member.userId, { userId: member.userId, email: member.email, username: member.username ?? null, plays: 0, wins: 0, winRate: 0, secondPlaces: 0, currentStreak: 0 });
	}
	const chronological = [...plays].sort((a, b) =>
		a.playedAt.getTime() - b.playedAt.getTime() || a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
	);
	for (const play of chronological) {
		for (const result of play.results) {
			const row = byPlayer.get(result.userId);
			if (!row) continue;
			row.plays += 1;
			if (result.placement === 1) {
				row.wins += 1;
				row.currentStreak += 1;
			} else {
				if (result.placement === 2) row.secondPlaces += 1;
				row.currentStreak = 0;
			}
		}
	}
	return [...byPlayer.values()]
		.map((row) => ({ ...row, winRate: row.plays === 0 ? 0 : row.wins / row.plays }))
		.sort((a, b) => b.winRate - a.winRate || b.wins - a.wins || b.secondPlaces - a.secondPlaces || b.currentStreak - a.currentStreak || (a.username ?? a.email ?? '').localeCompare(b.username ?? b.email ?? '', 'en', { sensitivity: 'base' }) || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0));
}
