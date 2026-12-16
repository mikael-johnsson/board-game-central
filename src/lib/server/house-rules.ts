import { and, asc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import type { AppDb } from './db/client';
import { houseRules } from './db/schema';

export const HOUSE_RULE_TAG_MAX_LENGTH = 24;
export const HOUSE_RULE_TAG_LIMIT = 8;
const MAX_TAG_INPUT_LENGTH = 240;

const tagText = z
	.string()
	.trim()
	.min(1, 'Tags cannot be empty.')
	.max(HOUSE_RULE_TAG_MAX_LENGTH, `Keep each tag to ${HOUSE_RULE_TAG_MAX_LENGTH} characters or fewer.`)
	.regex(/^[\p{L}\p{N}]+(?:[ -][\p{L}\p{N}]+)*$/u, 'Tags can contain letters, numbers, spaces and single hyphens.')
	.transform((tag) => tag.toLocaleLowerCase('en'));

/** One comma-separated form field; deduplicates case-insensitively without changing existing casing. */
export const tagsInput = z
	.preprocess((value) => (value === null || value === undefined ? '' : value), z.string())
	.transform((value, ctx) => {
		if (value.length > MAX_TAG_INPUT_LENGTH) {
			ctx.addIssue({ code: 'custom', message: 'Keep the list of tags short.' });
			return z.NEVER;
		}
		const seen = new Set<string>();
		const tags: string[] = [];
		for (const raw of value.split(',')) {
			const candidate = raw.trim();
			if (!candidate) continue;
			const parsed = tagText.safeParse(candidate);
			if (!parsed.success) {
				ctx.addIssue({ code: 'custom', message: parsed.error.issues[0].message });
				return z.NEVER;
			}
			if (seen.has(parsed.data)) continue;
			seen.add(parsed.data);
			tags.push(candidate.replace(/\s+/g, ' '));
		}
		if (tags.length > HOUSE_RULE_TAG_LIMIT) {
			ctx.addIssue({ code: 'custom', message: `Use at most ${HOUSE_RULE_TAG_LIMIT} tags.` });
			return z.NEVER;
		}
		return tags;
	});

export const houseRuleInput = z.object({
	title: z
		.string()
		.trim()
		.min(3, 'Give the house rule a title (3+ characters).')
		.max(120, 'Keep the title to 120 characters or fewer.'),
	body: z
		.string()
		.trim()
		.min(10, 'Describe the house rule in a sentence or two (10+ characters).')
		.max(1000, 'Keep the house rule to 1,000 characters or fewer.'),
	tags: tagsInput
});
export const houseRuleId = z.uuid('That house rule could not be found.');

/** Filtering uses the normalized tag token; one optional tag is active at a time. */
export function normalizeFilterTag(tag: string | null | undefined): string | null {
	if (!tag) return null;
	const parsed = tagText.safeParse(tag);
	return parsed.success ? parsed.data : null;
}

export type HouseRuleSummary = {
	id: string;
	gameId: string;
	authorId: string;
	title: string;
	body: string;
	tags: string[];
	createdAt: Date;
	updatedAt: Date;
};

/** The direct DB role bypasses RLS; expose only the game's public rules or the caller's own. */
export async function listHouseRules(db: AppDb, gameId: string, userId: string | null) {
	return db
		.select({
			id: houseRules.id,
			gameId: houseRules.gameId,
			authorId: houseRules.authorId,
			title: houseRules.title,
			body: houseRules.body,
			tags: houseRules.tags,
			createdAt: houseRules.createdAt,
			updatedAt: houseRules.updatedAt
		})
		.from(houseRules)
		.where(
			and(
				eq(houseRules.gameId, gameId),
				userId
					? or(eq(houseRules.visibility, 'public'), eq(houseRules.authorId, userId))
					: eq(houseRules.visibility, 'public')
			)
		)
		.orderBy(asc(houseRules.createdAt), asc(houseRules.id));
}

export function matchingHouseRules(rules: readonly HouseRuleSummary[], tag: string | null): HouseRuleSummary[] {
	const normalized = normalizeFilterTag(tag);
	return normalized
		? rules.filter((rule) => rule.tags.some((existing) => existing.toLocaleLowerCase('en') === normalized))
		: [...rules];
}

export function availableTags(rules: readonly HouseRuleSummary[]): string[] {
	const tags = new Map<string, string>();
	for (const rule of rules) {
		for (const tag of rule.tags) {
			const normalized = normalizeFilterTag(tag);
			if (normalized && !tags.has(normalized)) tags.set(normalized, tag);
		}
	}
	return [...tags.values()].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
}

export async function createHouseRule(
	db: AppDb,
	userId: string,
	gameId: string,
	input: z.infer<typeof houseRuleInput>
): Promise<{ id: string }> {
	const [created] = await db
		.insert(houseRules)
		.values({ gameId, authorId: userId, ...input, visibility: 'public' })
		.returning({ id: houseRules.id });
	return created;
}

export async function updateHouseRule(
	db: AppDb,
	userId: string,
	gameId: string,
	ruleId: string,
	input: z.infer<typeof houseRuleInput>
): Promise<{ status: 'updated' } | { status: 'not_found' }> {
	const [updated] = await db
		.update(houseRules)
		.set({ ...input, updatedAt: new Date() })
		.where(
			and(
				eq(houseRules.id, ruleId),
				eq(houseRules.gameId, gameId),
				eq(houseRules.authorId, userId),
				or(eq(houseRules.visibility, 'public'), eq(houseRules.authorId, userId))
			)
		)
		.returning({ id: houseRules.id });
	return updated ? { status: 'updated' } : { status: 'not_found' };
}

export async function deleteHouseRule(
	db: AppDb,
	userId: string,
	gameId: string,
	ruleId: string
): Promise<{ status: 'deleted' } | { status: 'not_found' }> {
	const [deleted] = await db
		.delete(houseRules)
		.where(
			and(
				eq(houseRules.id, ruleId),
				eq(houseRules.gameId, gameId),
				eq(houseRules.authorId, userId)
			)
		)
		.returning({ id: houseRules.id });
	return deleted ? { status: 'deleted' } : { status: 'not_found' };
}
