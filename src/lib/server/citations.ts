import { and, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import type { AppDb } from './db/client';
import { houseRules, ruleChunks, rulebookDocuments } from './db/schema';
import type { Citation, CitationKind } from '#lib/ai/prompts/rules';

export type CitationSource = {
	kind: CitationKind;
	text: string;
};

export const citationSourceRequest = z.object({
	kind: z.enum(['official', 'house']),
	sourceId: z.string().uuid()
});

/** Fetch the full source only when the viewer can read the source in this game. */
export async function getCitationSource(
	db: AppDb,
	userId: string,
	gameId: string,
	input: { kind: CitationKind; sourceId: string }
): Promise<CitationSource | null> {
	if (input.kind === 'official') {
		const [row] = await db
			.select({ content: ruleChunks.content })
			.from(ruleChunks)
			.innerJoin(rulebookDocuments, eq(rulebookDocuments.id, ruleChunks.documentId))
			.where(
				and(
					eq(ruleChunks.id, input.sourceId),
					eq(ruleChunks.gameId, gameId),
					eq(rulebookDocuments.gameId, gameId),
					or(eq(rulebookDocuments.ownerId, userId), eq(rulebookDocuments.visibility, 'public'))
				)
			)
			.limit(1);
		return row ? { kind: 'official', text: row.content } : null;
	}
	const [row] = await db
		.select({ body: houseRules.body })
		.from(houseRules)
		.where(
			and(
				eq(houseRules.id, input.sourceId),
				eq(houseRules.gameId, gameId),
				or(eq(houseRules.authorId, userId), eq(houseRules.visibility, 'public'))
			)
		)
		.limit(1);
	return row ? { kind: 'house', text: row.body } : null;
}

/** A citation can be expanded only when it has a permitted source identity. */
export function citationSourceId(citation: Citation): string | null {
	if (citation.kind === 'official') return citation.sourceChunkId ?? null;
	return citation.sourceHouseRuleId ?? null;
}
