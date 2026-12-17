import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { AppDb } from './db/client';
import { profiles } from './db/schema';
import { USERNAME_MAX_LENGTH } from '#lib/display';

type ReadDb = Pick<AppDb, 'select'>;

export const usernameInput = z.object({
	username: z
		.string()
		.transform((value) => value.trim())
		.refine((value) => value.length > 0, 'Enter a username.')
		.refine((value) => value.length <= USERNAME_MAX_LENGTH, `Keep the username to ${USERNAME_MAX_LENGTH} characters or fewer.`)
		.refine((value) => !/[\p{Cc}\p{Cf}]/u.test(value), 'The username cannot contain control characters.')
});

/** Trimmed display name and its normalized key used for case-insensitive uniqueness. */
export function usernameCandidate(raw: string): { username: string; normalized: string } {
	const username = raw.trim();
	return { username, normalized: username.toLocaleLowerCase('en') };
}

export class ProfileError extends Error {
	constructor(readonly code: 'invalid' | 'taken' | 'unavailable', message: string) {
		super(message);
		this.name = 'ProfileError';
	}
}

function isUniqueViolation(error: unknown): boolean {
	const value = error as { code?: string; cause?: { code?: string } };
	return value.code === '23505' || value.cause?.code === '23505';
}

/** Read the caller's own profile. The direct connection bypasses RLS, so scope by userId. */
export async function getProfile(db: ReadDb, userId: string): Promise<{ username: string } | null> {
	const [row] = await db.select({ username: profiles.username }).from(profiles).where(eq(profiles.userId, userId)).limit(1);
	return row ?? null;
}

/** Creates or replaces only the caller's profile; concurrent duplicates are rejected by the DB. */
export async function saveProfile(db: AppDb, userId: string, rawUsername: string): Promise<{ username: string }> {
	const parsed = usernameInput.safeParse({ username: rawUsername });
	if (!parsed.success) throw new ProfileError('invalid', parsed.error.issues[0].message);
	const { username } = usernameCandidate(parsed.data.username);
	try {
		const [row] = await db
			.insert(profiles)
			.values({ userId, username })
			.onConflictDoUpdate({ target: profiles.userId, set: { username, updatedAt: new Date() } })
			.returning({ username: profiles.username });
		return row;
	} catch (error) {
		if (isUniqueViolation(error)) throw new ProfileError('taken', 'That username is already in use. Try another one.');
		console.error('[profiles] save failed:', (error as Error).message);
		throw new ProfileError('unavailable', 'Could not save your username right now. Try again.');
	}
}

/** Batch-resolve display usernames for members the caller can already see. */
export async function listProfiles(db: ReadDb, userIds: readonly string[]): Promise<Map<string, string>> {
	if (userIds.length === 0) return new Map();
	const rows = await db
		.select({ userId: profiles.userId, username: profiles.username })
		.from(profiles)
		.where(sql`${profiles.userId} in (${sql.join(userIds.map((id) => sql`${id}`), sql`, `)})`);
	return new Map(rows.map((row) => [row.userId, row.username]));
}
