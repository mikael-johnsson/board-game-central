import { and, asc, desc, eq } from 'drizzle-orm';
import type { AppDb } from './db/client';
import { chatMessages, chatThreads } from './db/schema';
import type { Citation } from '#lib/ai/prompts/rules';

export type StoredChatMessage = {
	id: string;
	role: 'user' | 'assistant';
	content: string;
	citations: Citation[];
	createdAt: Date;
};

/**
 * Chat persistence. Every function takes an injected db so scripts and routes
 * share the code; all queries are scoped by userId because the direct
 * connection bypasses RLS.
 */
export async function findLatestThread(
	db: AppDb,
	userId: string,
	gameId: string
): Promise<{ id: string } | null> {
	const [thread] = await db
		.select({ id: chatThreads.id })
		.from(chatThreads)
		.where(and(eq(chatThreads.userId, userId), eq(chatThreads.gameId, gameId)))
		.orderBy(desc(chatThreads.createdAt))
		.limit(1);
	return thread ?? null;
}

/** Creates the thread only when a question is actually asked, not on page load. */
export async function ensureThread(
	db: AppDb,
	userId: string,
	gameId: string
): Promise<{ id: string }> {
	const existing = await findLatestThread(db, userId, gameId);
	if (existing) return existing;
	const [thread] = await db
		.insert(chatThreads)
		.values({ userId, gameId })
		.returning({ id: chatThreads.id });
	return thread;
}

export async function assertThread(
	db: AppDb,
	userId: string,
	gameId: string,
	threadId: string
): Promise<{ id: string } | null> {
	const [thread] = await db
		.select({ id: chatThreads.id })
		.from(chatThreads)
		.where(
			and(
				eq(chatThreads.id, threadId),
				eq(chatThreads.userId, userId),
				eq(chatThreads.gameId, gameId)
			)
		)
		.limit(1);
	return thread ?? null;
}

export async function listThreadMessages(
	db: AppDb,
	userId: string,
	threadId: string,
	limit = 50
): Promise<StoredChatMessage[]> {
	const rows = await db
		.select({
			id: chatMessages.id,
			role: chatMessages.role,
			content: chatMessages.content,
			citations: chatMessages.citations,
			createdAt: chatMessages.createdAt
		})
		.from(chatMessages)
		.innerJoin(chatThreads, eq(chatThreads.id, chatMessages.threadId))
		.where(and(eq(chatMessages.threadId, threadId), eq(chatThreads.userId, userId)))
		.orderBy(asc(chatMessages.createdAt))
		.limit(limit);

	return rows.map((row) => ({
		...row,
		citations: (row.citations ?? []) as Citation[]
	}));
}

export async function saveMessage(
	db: AppDb,
	input: {
		threadId: string;
		role: 'user' | 'assistant';
		content: string;
		citations?: Citation[];
	}
): Promise<StoredChatMessage> {
	const [message] = await db
		.insert(chatMessages)
		.values({
			threadId: input.threadId,
			role: input.role,
			content: input.content,
			citations: input.citations ?? []
		})
		.returning({
			id: chatMessages.id,
			role: chatMessages.role,
			content: chatMessages.content,
			citations: chatMessages.citations,
			createdAt: chatMessages.createdAt
		});
	return { ...message, citations: (message.citations ?? []) as Citation[] };
}
