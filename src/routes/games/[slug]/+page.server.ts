import { error, fail } from '@sveltejs/kit';
import { and, asc, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { createEmbedder } from '#lib/ai/embeddings';
import { extractPdfText } from '#lib/ingest/pdf';
import { ingestRulebook } from '#lib/ingest/ingest';
import { getDb } from '#lib/server/db';
import { games, houseRules, rulebookDocuments, ruleChunks } from '#lib/server/db/schema';
import { findLatestThread, listThreadMessages } from '#lib/server/chat';
import { getAdminSupabase } from '#lib/supabase/admin';
import { AI_API_KEY, AI_EMBEDDING_MODEL, AI_PROVIDER } from '$app/env/private';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';

const BUCKET = 'rulebooks';
const MAX_PDF_BYTES = 15 * 1024 * 1024;

const textSchema = z.object({
	title: z.string().trim().min(3, 'Give the rulebook a title (3+ characters)').max(120),
	text: z
		.string()
		.trim()
		.min(400, 'Too little text to index — paste at least a section or two of the rulebook.')
});

const houseRuleSchema = z.object({
	title: z.string().trim().min(3, 'Give the house rule a title (3+ characters)').max(120),
	body: z
		.string()
		.trim()
		.min(10, 'Describe the house rule in a sentence or two (10+ characters).')
		.max(1000)
});

function getEmbedder() {
	return createEmbedder({ provider: AI_PROVIDER, apiKey: AI_API_KEY, model: AI_EMBEDDING_MODEL });
}

async function getGame(slug: string) {
	const [game] = await getDb().select().from(games).where(eq(games.slug, slug)).limit(1);
	if (!game) error(404, `No game with slug "${slug}" on the shelf.`);
	return game;
}

export const load: PageServerLoad = async ({ params, locals }) => {
	const db = getDb();
	const [game] = await db.select().from(games).where(eq(games.slug, params.slug)).limit(1);
	if (!game) error(404, `No game with slug "${params.slug}" on the shelf.`);

	const rules = await db
		.select()
		.from(houseRules)
		.where(eq(houseRules.gameId, game.id))
		.orderBy(asc(houseRules.createdAt));

	let documents: Array<{
		id: string;
		title: string;
		status: 'processing' | 'ready' | 'failed';
		createdAt: Date;
		chunkCount: number;
	}> = [];

	let chat: {
		threadId: string | null;
		messages: Awaited<ReturnType<typeof listThreadMessages>>;
	} = { threadId: null, messages: [] };

	if (locals.user) {
		const thread = await findLatestThread(db, locals.user.id, game.id);
		if (thread) {
			chat = {
				threadId: thread.id,
				messages: await listThreadMessages(db, locals.user.id, thread.id)
			};
		}
	}

	if (locals.user) {
		documents = await db
			.select({
				id: rulebookDocuments.id,
				title: rulebookDocuments.title,
				status: rulebookDocuments.status,
				createdAt: rulebookDocuments.createdAt,
				chunkCount: count(ruleChunks.id)
			})
			.from(rulebookDocuments)
			.leftJoin(ruleChunks, eq(ruleChunks.documentId, rulebookDocuments.id))
			.where(and(eq(rulebookDocuments.gameId, game.id), eq(rulebookDocuments.ownerId, locals.user.id)))
			.groupBy(rulebookDocuments.id)
			.orderBy(asc(rulebookDocuments.createdAt));
	}

	return {
		game,
		houseRules: rules,
		documents,
		embedder: getEmbedder().name,
		chat
	};
};

async function ensureBucket() {
	const admin = getAdminSupabase();
	if (!admin) return null;
	const { data } = await admin.storage.getBucket(BUCKET);
	if (!data) {
		const { error: createError } = await admin.storage.createBucket(BUCKET, { public: false });
		if (createError) return null;
	}
	return admin;
}

export const actions: Actions = {
	ingestText: async ({ request, params, locals }) => {
		if (!locals.user) return fail(401, { ingest: 'Sign in to add a rulebook.' });

		const form = await request.formData();
		const parsed = textSchema.safeParse({
			title: form.get('title'),
			text: form.get('text')
		});
		if (!parsed.success) {
			return fail(400, { ingest: parsed.error.issues[0].message });
		}

		const game = await getGame(params.slug);
		try {
			const result = await ingestRulebook({
				db: getDb(),
				embedder: getEmbedder(),
				gameId: game.id,
				ownerId: locals.user.id,
				title: parsed.data.title,
				text: parsed.data.text
			});
			return { success: `Indexed ${result.chunkCount} chunks with ${result.embedder} embeddings.` };
		} catch (err) {
			return fail(400, { ingest: (err as Error).message });
		}
	},

	uploadPdf: async ({ request, params, locals }) => {
		if (!locals.user) return fail(401, { ingest: 'Sign in to add a rulebook.' });

		const form = await request.formData();
		const file = form.get('file');
		const title = String(form.get('title') ?? '').trim() || 'Rulebook PDF';

		if (!(file instanceof File) || file.size === 0) {
			return fail(400, { ingest: 'Choose a PDF file to upload.' });
		}
		if (file.size > MAX_PDF_BYTES) {
			return fail(400, { ingest: 'That PDF is larger than 15 MB.' });
		}

		const bytes = new Uint8Array(await file.arrayBuffer());
		let extracted;
		try {
			extracted = await extractPdfText(bytes);
		} catch {
			return fail(400, { ingest: 'Could not read that PDF. Is it a valid PDF file?' });
		}

		const admin = await ensureBucket();
		let storagePath: string | null = null;
		if (admin) {
			storagePath = `${locals.user.id}/${crypto.randomUUID()}.pdf`;
			const { error: uploadError } = await admin.storage
				.from(BUCKET)
				.upload(storagePath, bytes, { contentType: 'application/pdf' });
			if (uploadError) {
				console.warn('[storage] upload failed:', uploadError.message);
				storagePath = null; // ingest proceeds from the extracted text either way
			}
		}

		const game = await getGame(params.slug);
		try {
			const result = await ingestRulebook({
				db: getDb(),
				embedder: getEmbedder(),
				gameId: game.id,
				ownerId: locals.user.id,
				title,
				text: extracted.text,
				storagePath,
				pageCount: extracted.pageCount
			});
			return { success: `Indexed ${result.chunkCount} chunks from ${extracted.pageCount} pages.` };
		} catch (err) {
			return fail(400, { ingest: (err as Error).message });
		}
	},

	createHouseRule: async ({ request, params, locals }) => {
		if (!locals.user) return fail(401, { houseRule: 'Sign in to add a house rule.' });

		const form = await request.formData();
		const parsed = houseRuleSchema.safeParse({
			title: form.get('title'),
			body: form.get('body')
		});
		if (!parsed.success) {
			return fail(400, { houseRule: parsed.error.issues[0].message });
		}

		const game = await getGame(params.slug);
		await getDb().insert(houseRules).values({
			gameId: game.id,
			authorId: locals.user.id,
			title: parsed.data.title,
			body: parsed.data.body,
			visibility: 'public'
		});
		return { houseRuleSuccess: 'House rule added. It is now part of the rule chat for this game.' };
	}
};
