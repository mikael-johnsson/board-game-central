import { json } from '@sveltejs/kit';
import { and, asc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import type { RequestHandler } from './$types';
import { createChatStreamer, type ChatMessage } from '#lib/ai/chat';
import { createEmbedder } from '#lib/ai/embeddings';
import {
	buildQuestionPrompt,
	buildRuleSystemPrompt,
	citedCitations,
	houseRuleToSource,
	NO_SOURCE_ANSWER,
	toCitation,
	type Citation,
	type PromptSource
} from '#lib/ai/prompts/rules';
import { getDb } from '#lib/server/db';
import { games, houseRules } from '#lib/server/db/schema';
import { assertThread, ensureThread, listThreadMessages, pruneChatHistory, saveMessage } from '#lib/server/chat';
import { retrieveChunks } from '#lib/server/retrieval';
import {
	AI_API_KEY,
	AI_CHAT_MODEL,
	AI_EMBEDDING_MODEL,
	AI_PROVIDER
} from '$app/env/private';

/** Retrieve broadly, then keep the best few for the prompt (reranking is out of scope). */
const RETRIEVE_LIMIT = 20;
const PROMPT_SOURCE_LIMIT = 5;
const HISTORY_LIMIT = 8;
const HOUSE_RULE_LIMIT = 20;

const bodySchema = z.object({
	question: z.string().trim().min(3, 'Ask a rule question (3+ characters)').max(500),
	threadId: z.string().uuid().optional()
});

function sseEvent(payload: Record<string, unknown>): string {
	return `data: ${JSON.stringify(payload)}\n\n`;
}

export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!locals.user) {
		return json({ error: 'Sign in to ask a rule question.' }, { status: 401 });
	}

	let parsed: z.infer<typeof bodySchema>;
	try {
		parsed = bodySchema.parse(await request.json());
	} catch {
		return json({ error: 'Ask a rule question (3–500 characters).' }, { status: 400 });
	}

	const db = getDb();
	const [game] = await db.select().from(games).where(eq(games.slug, params.slug)).limit(1);
	if (!game) {
		return json({ error: `No game with slug "${params.slug}" on the shelf.` }, { status: 404 });
	}

	const embedder = createEmbedder({
		provider: AI_PROVIDER,
		apiKey: AI_API_KEY,
		model: AI_EMBEDDING_MODEL
	});
	let retrieved;
	try {
		const [queryVector] = await embedder.embed([parsed.question]);
		retrieved = await retrieveChunks(db, {
			gameId: game.id,
			queryVector,
			ownerId: locals.user.id,
			limit: RETRIEVE_LIMIT,
			minSimilarity: 0.15
		});
	} catch (err) {
		console.error('[chat] retrieval failed:', (err as Error).message);
		return json({ error: 'Could not search the rulebook right now. Try again.' }, { status: 502 });
	}

	try {
		await pruneChatHistory(db, locals.user.id);
	} catch (err) {
		console.error('[chat] history cleanup failed:', (err as Error).message);
	}

	const thread = parsed.threadId
		? await assertThread(db, locals.user.id, game.id, parsed.threadId)
		: await ensureThread(db, locals.user.id, game.id);

	if (!thread) {
		return json({ error: 'That conversation no longer exists.' }, { status: 404 });
	}

	await saveMessage(db, {
		threadId: thread.id,
		role: 'user',
		content: parsed.question
	});

	const officialSources: PromptSource[] = retrieved.slice(0, PROMPT_SOURCE_LIMIT).map((chunk) => ({
		id: chunk.id,
		documentId: chunk.documentId,
		section: chunk.section,
		pageFrom: chunk.pageFrom,
		pageTo: chunk.pageTo,
		content: chunk.content,
		kind: 'official'
	}));

	// House rules are short original text, so they are not vector-searched:
	// the game's public rules plus the asker's own are included whole, always
	// labelled `kind: 'house'` so they can never pass as official text.
	const rules = await db
		.select({ id: houseRules.id, title: houseRules.title, body: houseRules.body })
		.from(houseRules)
		.where(
			and(
				eq(houseRules.gameId, game.id),
				or(eq(houseRules.visibility, 'public'), eq(houseRules.authorId, locals.user.id))
			)
		)
		.orderBy(asc(houseRules.createdAt))
		.limit(HOUSE_RULE_LIMIT);
	const houseSources: PromptSource[] = rules.map((rule) => houseRuleToSource(rule));

	const sources: PromptSource[] = [...officialSources, ...houseSources];
	const allCitations: Citation[] = sources.map((source) => toCitation(source, game.id));

	const history = await listThreadMessages(db, locals.user.id, thread.id, HISTORY_LIMIT);
	const priorMessages: ChatMessage[] = history
		.slice(0, -1) // the just-saved user question is passed separately with its sources
		.map((message) => ({ role: message.role, content: message.content }));

	const chatStreamer = createChatStreamer({
		provider: AI_PROVIDER,
		apiKey: AI_API_KEY,
		model: AI_CHAT_MODEL
	});

	const system = buildRuleSystemPrompt({ name: game.name, editionNote: game.editionNote });
	const questionPrompt =
		sources.length > 0
			? buildQuestionPrompt(parsed.question, sources)
			: `Question: ${parsed.question}\n\nSources: none.`;

	const encoder = new TextEncoder();
	const stream = new ReadableStream<Uint8Array>({
		async start(controller) {
			const send = (payload: Record<string, unknown>) =>
				controller.enqueue(encoder.encode(sseEvent(payload)));

			send({ type: 'thread', threadId: thread.id, chatModel: chatStreamer.name });

			try {
				let answer: string;
				if (sources.length === 0) {
					// Honest degradation without spending a model call.
					answer = NO_SOURCE_ANSWER;
					send({ type: 'delta', text: answer });
				} else {
					answer = '';
					for await (const delta of chatStreamer.stream({
						system,
						messages: [...priorMessages, { role: 'user', content: questionPrompt }]
					})) {
						answer += delta;
						send({ type: 'delta', text: delta });
					}
				}

				// Only show the citations the answer actually tagged with [id].
				const citations = citedCitations(answer, allCitations);
				const saved = await saveMessage(db, {
					threadId: thread.id,
					role: 'assistant',
					content: answer,
					citations
				});
				send({ type: 'done', citations, messageId: saved.id });
			} catch (err) {
				console.error('[chat] stream failed:', (err as Error).message);
				send({ type: 'error', message: 'The rule chat failed. Try asking again.' });
			} finally {
				try {
					controller.close();
				} catch {
					// Client already cancelled the stream.
				}
			}
		}
	});

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-cache',
			connection: 'keep-alive',
			'x-accel-buffering': 'no'
		}
	});
};
