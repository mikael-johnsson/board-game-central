import { eq } from 'drizzle-orm';
import type { Embedder } from '#lib/ai/embeddings';
import type { AppDb } from '#lib/server/db/client';
import { ruleChunks, rulebookDocuments } from '#lib/server/db/schema';
import { chunkRulebookText } from './chunk';

export type IngestInput = {
	db: AppDb;
	embedder: Embedder;
	gameId: string;
	ownerId: string;
	title: string;
	text: string;
	storagePath?: string | null;
	sourceUrl?: string | null;
	pageCount?: number | null;
};

export type IngestResult = {
	documentId: string;
	chunkCount: number;
	embedder: string;
};

const EMBED_BATCH = 64;

/**
 * Ingest a rulebook: chunk → embed → store. The document row is created first so
 * a failed run leaves a visible `failed` status instead of a silent no-op.
 */
export async function ingestRulebook(input: IngestInput): Promise<IngestResult> {
	const { db, embedder, gameId, ownerId, title, text } = input;

	const [document] = await db
		.insert(rulebookDocuments)
		.values({
			gameId,
			ownerId,
			title,
			visibility: 'private',
			storagePath: input.storagePath ?? null,
			sourceUrl: input.sourceUrl ?? null,
			pageCount: input.pageCount ?? null,
			status: 'processing'
		})
		.returning();

	try {
		const drafts = chunkRulebookText(text);
		if (drafts.length === 0) {
			throw new Error('No indexable text found. If this is a PDF, it may be scanned images.');
		}

		for (let offset = 0; offset < drafts.length; offset += EMBED_BATCH) {
			const batch = drafts.slice(offset, offset + EMBED_BATCH);
			const vectors = await embedder.embed(batch.map((chunk) => chunk.content));

			await db.insert(ruleChunks).values(
				batch.map((chunk, index) => ({
					documentId: document.id,
					gameId,
					ordinal: chunk.ordinal,
					section: chunk.section,
					pageFrom: chunk.pageFrom,
					pageTo: chunk.pageTo,
					content: chunk.content,
					embedding: vectors[index]
				}))
			);
		}

		await db
			.update(rulebookDocuments)
			.set({ status: 'ready' })
			.where(eq(rulebookDocuments.id, document.id));

		return { documentId: document.id, chunkCount: drafts.length, embedder: embedder.name };
	} catch (error) {
		await db
			.update(rulebookDocuments)
			.set({ status: 'failed' })
			.where(eq(rulebookDocuments.id, document.id));
		throw error;
	}
}
