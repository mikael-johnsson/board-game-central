import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { createDb, type AppDb } from './db/client';
import { chatMessages, chatThreads } from './db/schema';
import { listThreadMessages, pruneChatHistory, saveMessage } from './chat';
import { CHAT_HISTORY_TTL_MS } from './chat';

const url = process.env.BGC_TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
suite('chat history retention and RLS', () => {
	let db: AppDb;
	let close: () => Promise<void>;
	const owner = '58000000-0000-4000-8000-000000000001';
	const other = '58000000-0000-4000-8000-000000000002';
	let threadId: string;
	let otherThreadId: string;

	beforeAll(async () => {
		if (!url) return;
		({ db, close } = createDb(url));
		await db.execute(sql`delete from chat_messages where thread_id in (select id from chat_threads where user_id in (${owner}, ${other}))`);
		await db.execute(sql`delete from chat_threads where user_id in (${owner}, ${other})`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${other})`);
		await db.execute(sql`insert into auth.users (id, email) values (${owner}, 'chat-retention-owner@example.test'), (${other}, 'chat-retention-other@example.test')`);
		const [game] = await db.execute<{ id: string }>(sql`select id from games limit 1`);
		if (!game) throw new Error('Seed a game first.');
		threadId = (await db.insert(chatThreads).values({ userId: owner, gameId: game.id }).returning({ id: chatThreads.id }))[0].id;
		otherThreadId = (await db.insert(chatThreads).values({ userId: other, gameId: game.id }).returning({ id: chatThreads.id }))[0].id;
	});

	afterAll(async () => {
		if (!url) return;
		await db.execute(sql`delete from chat_messages where thread_id in (${threadId}, ${otherThreadId})`);
		await db.execute(sql`delete from chat_threads where id in (${threadId}, ${otherThreadId})`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${other})`);
		await close();
	});

	it('shows messages inside the window and excludes older ones', async () => {
		const now = new Date();
		await db.insert(chatMessages).values([
			{ threadId, role: 'user', content: 'fresh', createdAt: new Date(now.getTime() - 59 * 60 * 1000) },
			{ threadId, role: 'assistant', content: 'old', createdAt: new Date(now.getTime() - 61 * 60 * 1000) }
		]);
		const rows = await listThreadMessages(db, owner, threadId, 50, now);
		expect(rows.map((row) => row.content)).toEqual(['fresh']);
	});

	it('deletes only this user’s expired messages and now-empty threads', async () => {
		const now = new Date();
		await db.insert(chatMessages).values([
			{ threadId, role: 'user', content: 'recent', createdAt: new Date(now.getTime() - 5 * 60 * 1000) },
			{ threadId: otherThreadId, role: 'user', content: 'keep recent', createdAt: new Date(now.getTime() - 5 * 60 * 1000) }
		]);
		await db.insert(chatMessages).values([
			{ threadId, role: 'user', content: 'expired', createdAt: new Date(now.getTime() - CHAT_HISTORY_TTL_MS - 1000) },
			{ threadId: otherThreadId, role: 'user', content: 'keep other', createdAt: new Date(now.getTime() - CHAT_HISTORY_TTL_MS - 1000) }
		]);
		await expect(pruneChatHistory(db, owner, now)).resolves.toEqual({ messagesDeleted: 2, threadsDeleted: 0 });
		const remaining = await db.select({ id: chatMessages.id, content: chatMessages.content }).from(chatMessages).where(eq(chatMessages.threadId, otherThreadId));
		expect(remaining.map((row) => row.content)).toContain('keep other');
		expect((await listThreadMessages(db, owner, threadId, 50, now)).map((row) => row.content)).toEqual(expect.arrayContaining(['fresh', 'recent']));
		await db.execute(sql`delete from chat_messages where thread_id = ${otherThreadId}`);
		await db.execute(sql`insert into chat_threads (user_id, game_id) select ${owner}, game_id from chat_threads where id = ${otherThreadId}`);
		const emptyThread = (await db.execute<{ id: string }>(sql`select id from chat_threads where user_id = ${owner} order by created_at desc limit 1`))[0].id;
		await expect(pruneChatHistory(db, owner, now)).resolves.toEqual({ messagesDeleted: 0, threadsDeleted: 1 });
		expect(await db.select({ id: chatThreads.id }).from(chatThreads).where(eq(chatThreads.id, emptyThread))).toEqual([]);
	});

	it('prevents the API role from deleting another user’s chat history', async (ctx) => {
		if (!url) ctx.skip();
		const canDelete = await db.execute<{ allowed: boolean }>(sql`select has_table_privilege('authenticated', 'public.chat_messages', 'DELETE') as allowed`);
		expect(canDelete[0]?.allowed).toBe(true);
		await db.insert(chatMessages).values({ threadId, role: 'user', content: 'protected' });
		await db.transaction(async (tx) => {
			await tx.execute(sql`set local role authenticated`);
			await tx.execute(sql`select set_config('request.jwt.claim.sub', ${other}, true)`);
			const rows = await tx.select({ id: chatMessages.id }).from(chatMessages).where(eq(chatMessages.threadId, threadId));
			expect(rows).toEqual([]);
		});
	});
});
