import { and, eq, isNotNull, sql } from 'drizzle-orm';
import type { AppDb } from './db/client';
import { ruleChunks } from './db/schema';

export type RetrievedChunk = {
	id: string;
	documentId: string;
	ordinal: number;
	section: string | null;
	pageFrom: number | null;
	pageTo: number | null;
	content: string;
	similarity: number;
};

export type RetrievalOptions = {
	gameId: string;
	queryVector: number[];
	/** Owner filter: only chunks from this user's private documents (plus public ones). */
	ownerId: string | null;
	limit?: number;
	minSimilarity?: number;
};

function toVectorLiteral(vector: number[]): string {
	return `[${vector.join(',')}]`;
}

/**
 * Vector similarity search scoped to one game. The direct Postgres connection
 * bypasses RLS, so ownership is filtered explicitly here.
 */
export async function retrieveChunks(db: AppDb, options: RetrievalOptions): Promise<RetrievedChunk[]> {
	const { gameId, queryVector, ownerId, limit = 8, minSimilarity = 0.2 } = options;

	const vectorLiteral = toVectorLiteral(queryVector);
	const distance = sql<number>`${ruleChunks.embedding} <=> ${vectorLiteral}::vector`;

	const rows = await db
		.select({
			id: ruleChunks.id,
			documentId: ruleChunks.documentId,
			ordinal: ruleChunks.ordinal,
			section: ruleChunks.section,
			pageFrom: ruleChunks.pageFrom,
			pageTo: ruleChunks.pageTo,
			content: ruleChunks.content,
			similarity: sql<number>`1 - (${distance})`
		})
		.from(ruleChunks)
		.where(
			and(
				eq(ruleChunks.gameId, gameId),
				isNotNull(ruleChunks.embedding),
				ownerId
					? sql`(rule_chunks.embedding <=> ${vectorLiteral}::vector) < ${1 - minSimilarity} and (
						select coalesce(bool_or(d.owner_id = ${ownerId} or d.visibility = 'public'), false)
						from rulebook_documents d where d.id = rule_chunks.document_id
					)`
					: sql`(rule_chunks.embedding <=> ${vectorLiteral}::vector) < ${1 - minSimilarity} and (
						select coalesce(bool_or(d.visibility = 'public'), false)
						from rulebook_documents d where d.id = rule_chunks.document_id
					)`
			)
		)
		.orderBy(distance)
		.limit(limit);

	return rows;
}
