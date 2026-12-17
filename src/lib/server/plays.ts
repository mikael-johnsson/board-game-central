import { and, eq, inArray, sql } from 'drizzle-orm';
import { groupMembers, groups, plays, playResults } from './db/schema';
import { z } from 'zod';
import type { AppDb } from './db/client';
import { listProfiles } from './profiles';

/** Results stay bounded so one entry cannot exhaust the request or UI. */
export const MAX_PLAY_PARTICIPANTS = 20;
export const MAX_PLAY_SCORE = 1_000_000;
const scoreSchema = z.number().int().min(0, 'Scores cannot be negative.').max(MAX_PLAY_SCORE, 'That score is too large.');
const placementSchema = z.number().int().min(1, 'Placements start at 1.').max(MAX_PLAY_PARTICIPANTS, 'That placement is too high.');

const uuid = z.uuid();
const optionalInteger = z.preprocess(
	(value) => (value === undefined || value === null || (typeof value === 'string' && value.trim() === '') ? null : value),
	z.union([z.number().int().min(0).max(MAX_PLAY_SCORE), z.string().trim().regex(/^\d+$/).transform((value) => Number(value)).refine((value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_PLAY_SCORE), z.null()])
);
const placement = z.union([z.number().int().min(1).max(MAX_PLAY_PARTICIPANTS), z.string().trim().regex(/^\d+$/).transform((value) => Number(value)).refine((value) => Number.isSafeInteger(value) && value >= 1 && value <= MAX_PLAY_PARTICIPANTS)]);
const optionalText = z.preprocess(
	(value) => (value === null || value === undefined ? '' : value),
	z.string().trim().max(500, 'Keep the note to 500 characters or fewer.').transform((text) => text || null)
);

export const playInput = z.object({
	gameId: uuid,
	playedAt: z.iso.date('Choose a valid date.'),
	notes: optionalText,
	results: z
		.array(z.object({ userId: uuid, placement, score: optionalInteger }))
		.min(1, 'Choose at least one participant.')
		.max(MAX_PLAY_PARTICIPANTS, `Keep a play to ${MAX_PLAY_PARTICIPANTS} participants or fewer.`)
});

export type PlayInput = z.infer<typeof playInput>;
export type PlayResultInput = PlayInput['results'][number];
/** Raw HTML form values retained when the action rejects an entry. */
export type PlayFormValues = {
	gameId: string; playedAt: string; notes: string;
	results: { userId: string; placement: string; score: string }[];
};
export type PlayResultSummary = {
	userId: string;
	email: string | null;
	username?: string | null;
	placement: number;
	score: number | null;
};

export type PlaySummary = {
	id: string;
	gameId: string;
	gameName: string;
	gameSlug: string;
	playedAt: Date;
	notes: string | null;
	loggedBy: string;
	loggerEmail: string | null;
	loggerUsername?: string | null;
	results: PlayResultSummary[];
};

export class PlayError extends Error {
	constructor(readonly code: 'forbidden' | 'group_not_found' | 'invalid' | 'unavailable', message: string) {
		super(message);
		this.name = 'PlayError';
	}
}

export type PlayCandidate = {
	userId: string;
	email?: string | null;
	placement?: string | number | null;
	score?: string | number | null;
};

/** Reject only invalid data, never repair ranks or scores on the player's behalf. */
export function validatePlayResults(results: readonly PlayCandidate[]): z.ZodIssue[] {
	if (results.length === 0) return [{ code: 'custom', path: ['results'], message: 'Choose at least one participant.' }];
	if (results.length > MAX_PLAY_PARTICIPANTS) return [{ code: 'custom', path: ['results'], message: `Keep a play to ${MAX_PLAY_PARTICIPANTS} participants or fewer.` }];
	const issues: z.ZodIssue[] = [];
	const seen = new Set<string>();
	const valid: PlayResultInput[] = [];
	for (const [index, result] of results.entries()) {
		if (seen.has(result.userId)) {
			issues.push({ code: 'custom', path: ['results', index, 'userId'], message: 'Each participant can appear only once.' });
		}
		seen.add(result.userId);
		const parsed = playInput.shape.results.element.safeParse(result);
		if (parsed.success) valid.push(parsed.data);
		else {
			for (const issue of parsed.error.issues) {
				const message = issue.path.includes('score') ? 'Enter a whole score from 0 to 1,000,000, or leave it blank.' : issue.path.includes('placement') ? 'Enter a whole placement from 1 to 20.' : issue.message;
				issues.push({ ...issue, message, path: ['results', index, ...issue.path] });
			}
		}
	}
	if (valid.length > 0 && !valid.some((result) => result.placement === 1)) {
		issues.push({ code: 'custom', path: ['results'], message: 'A play needs a winner at placement 1.' });
	}
	// Shared ranks are allowed (e.g. 1, 1, 2); skipped ranks are not.
	const ranks = new Set(valid.map((result) => result.placement));
	const maxRank = Math.max(...ranks);
	for (let rank = 1; rank <= maxRank; rank++) {
		if (!ranks.has(rank)) {
			issues.push({ code: 'custom', path: ['results'], message: 'Use consecutive placements starting at 1. Shared placements are allowed.' });
			break;
		}
	}
	return issues;
}

const playDatePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Calendar date as the first instant of that day UTC; the schema stores an instant, not a user timezone. */
export function playTimestamp(date: string): Date {
	const match = playDatePattern.exec(date);
	if (!match) throw new PlayError('invalid', 'Choose a valid date.');
	const [year, month, day] = match.slice(1).map(Number);
	const timestamp = new Date(Date.UTC(year, month - 1, day));
	if (timestamp.getUTCFullYear() !== year || timestamp.getUTCMonth() !== month - 1 || timestamp.getUTCDate() !== day) {
		throw new PlayError('invalid', 'Choose a valid date.');
	}
	return timestamp;
}

/** Direct queries bypass RLS: scope the history to the caller's active membership. */
export async function listPlays(db: AppDb, userId: string, groupId: string): Promise<PlaySummary[]> {
	const rows = await db.execute<{
		id: string; game_id: string; game_name: string; game_slug: string; played_at: Date;
		notes: string | null; logged_by: string; logger_email: string | null; user_id: string;
		email: string | null; placement: number; score: number | null;
	}>(sql`select p.id, p.game_id, g.name as game_name, g.slug as game_slug, p.played_at, p.notes,
			p.logged_by, logger.email as logger_email, r.user_id, player.email, r.placement, r.score
		from plays p
		join group_members viewer on viewer.group_id = p.group_id and viewer.user_id = ${userId} and viewer.status = 'active'
		join games g on g.id = p.game_id
		join play_results r on r.play_id = p.id
		left join auth.users logger on logger.id = p.logged_by
		left join auth.users player on player.id = r.user_id
		where p.group_id = ${groupId}
		order by p.played_at desc, p.created_at desc, p.id desc, r.placement, r.id`);
	const usernames = await listProfiles(db, [...new Set(rows.flatMap((row) => [row.logged_by, row.user_id]))]);
	const plays = new Map<string, PlaySummary>();
	for (const row of rows) {
		let play = plays.get(row.id);
		if (!play) {
			play = { id: row.id, gameId: row.game_id, gameName: row.game_name, gameSlug: row.game_slug,
				playedAt: new Date(row.played_at), notes: row.notes, loggedBy: row.logged_by,
				loggerEmail: row.logger_email, loggerUsername: usernames.get(row.logged_by) ?? null, results: [] };
			plays.set(row.id, play);
		}
		play.results.push({ userId: row.user_id, email: row.email, username: usernames.get(row.user_id) ?? null, placement: row.placement, score: row.score });
	}
	return [...plays.values()];
}

/**
 * Locks the group and the caller's membership while writing so a concurrent removal
 * or deletion cannot leave a play attached to a group the logger no longer belongs to.
 */
export async function createPlay(db: AppDb, userId: string, groupId: string, raw: PlayInput): Promise<{ id: string }> {
	const issues = validatePlayResults(raw.results);
	if (issues.length > 0) throw new PlayError('invalid', issues[0].message);
	const timestamp = playTimestamp(raw.playedAt);
	try {
		return await db.transaction(async (tx) => {
			const group = await tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId)).for('key share');
			const membership = await tx.select({ id: groupMembers.id }).from(groupMembers).where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId), eq(groupMembers.status, 'active'))).for('share');
			if (group.length === 0) throw new PlayError('group_not_found', 'This group no longer exists.');
			if (membership.length === 0) throw new PlayError('forbidden', 'Only active members can log plays.');

			const participants = raw.results.map((result) => result.userId);
			const game = await tx.execute<{ id: string }>(sql`select id from games where id = ${raw.gameId}`);
			if (game.length === 0) throw new PlayError('invalid', 'Choose one of the available games.');
			// A locked membership read blocks removal while this transaction finishes.
			const active = await tx.select({ id: groupMembers.id }).from(groupMembers).where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.status, 'active'), inArray(groupMembers.userId, participants))).for('key share');
			if (active.length !== participants.length) throw new PlayError('invalid', 'Every participant must be an active member of this group.');

			const [play] = await tx.insert(plays).values({ groupId, gameId: raw.gameId, playedAt: timestamp, notes: raw.notes, loggedBy: userId }).returning({ id: plays.id });
			await tx.insert(playResults).values(raw.results.map((result) => ({ playId: play.id, userId: result.userId, placement: result.placement, score: result.score, isWin: result.placement === 1 })));
			return play;
		});
	} catch (err) {
		if (err instanceof PlayError) throw err;
		console.error('[plays] create failed:', (err as Error).message, (err as { cause?: Error }).cause?.message);
		throw new PlayError('unavailable', 'Could not save this play right now. Your entries are still here; try again.');
	}
}
