import { error } from '@sveltejs/kit';
import { and, asc, eq } from 'drizzle-orm';
import type { PageServerLoad } from './$types';
import { getDb } from '#lib/server/db';
import { ruleChunks, rulebookDocuments } from '#lib/server/db/schema';

/** Chunk inspector: the fastest way to see exactly what the retriever will see. */
export const load: PageServerLoad = async ({ url, locals }) => {
	if (!locals.user) error(401, 'Sign in to inspect chunks.');

	const documentId = url.searchParams.get('document');
	if (!documentId) error(400, 'Missing ?document=<id>. The link is on each game page.');

	const db = getDb();
	const [document] = await db
		.select()
		.from(rulebookDocuments)
		.where(and(eq(rulebookDocuments.id, documentId), eq(rulebookDocuments.ownerId, locals.user.id)))
		.limit(1);
	if (!document) error(404, 'No such rulebook.');

	const chunks = await db
		.select({
			id: ruleChunks.id,
			ordinal: ruleChunks.ordinal,
			section: ruleChunks.section,
			pageFrom: ruleChunks.pageFrom,
			pageTo: ruleChunks.pageTo,
			content: ruleChunks.content
		})
		.from(ruleChunks)
		.where(eq(ruleChunks.documentId, documentId))
		.orderBy(asc(ruleChunks.ordinal));

	return { document: { id: document.id, title: document.title }, chunks };
};
