import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { createDb, type AppDb } from './db/client';
import { groupMembers, groups, plays, playResults } from './db/schema';
import { createPlay } from './plays';

const url = process.env.BGC_TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
suite('play RLS', () => {
	let db: AppDb;
	let close: () => Promise<void>;
	const owner = '54000000-0000-4000-8000-000000000001';
	const member = '54000000-0000-4000-8000-000000000002';
	const pending = '54000000-0000-4000-8000-000000000003';
	const outsider = '54000000-0000-4000-8000-000000000004';
	let groupId: string;
	let gameId: string;
	let playId: string;
	let canTestRls = false;
	beforeAll(async () => {
		if (!url) return;
		({ db, close } = createDb(url));
		await db.execute(sql`delete from groups where name = 'Play RLS test'`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${member}, ${pending}, ${outsider})`);
		await db.execute(sql`insert into auth.users (id, email) values (${owner}, 'rls-play-owner@example.test'), (${member}, 'rls-play-member@example.test'), (${pending}, 'rls-play-pending@example.test'), (${outsider}, 'rls-play-outsider@example.test')`);
		groupId = (await db.insert(groups).values({ name: 'Play RLS test', ownerId: owner, inviteCode: 'PLAYRLS1' }).returning({ id: groups.id }))[0].id;
		await db.insert(groupMembers).values([{ groupId, userId: owner, role: 'owner', status: 'active' }, { groupId, userId: member, status: 'active' }, { groupId, userId: pending, status: 'pending' }]);
		gameId = (await db.execute<{ id: string }>(sql`select id from games limit 1`))[0].id;
		canTestRls = Boolean((await db.execute<{ rls: boolean }>(sql`select ((select relrowsecurity from pg_class where oid = 'public.plays'::regclass) and (select relrowsecurity from pg_class where oid = 'public.play_results'::regclass)) as rls`))[0]?.rls);
		if (!canTestRls) return;
		playId = (await createPlay(db, owner, groupId, { gameId, playedAt: '2026-12-16', notes: null, results: [{ userId: owner, placement: 1, score: 20 }] })).id;
	});
	afterAll(async () => {
		if (!url) return;
		await db.execute(sql`delete from groups where name = 'Play RLS test'`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${member}, ${pending}, ${outsider})`);
		await close();
	});

	async function as<T>(userId: string, fn: (tx: Parameters<Parameters<AppDb['transaction']>[0]>[0]) => Promise<T>): Promise<T> {
		return db.transaction(async (tx) => {
			await tx.execute(sql`set local role authenticated`);
			await tx.execute(sql`select set_config('request.jwt.claim.sub', ${userId}, true)`);
			return fn(tx);
		});
	}

	it('shows plays and results only to active members of that group', async (ctx) => {
		if (!canTestRls) ctx.skip();
		expect(await as(owner, (tx) => tx.select({ id: plays.id }).from(plays).where(eq(plays.groupId, groupId)))).toHaveLength(1);
		expect(await as(member, (tx) => tx.select({ id: plays.id }).from(plays).where(eq(plays.groupId, groupId)))).toHaveLength(1);
		expect(await as(member, (tx) => tx.select({ id: playResults.id }).from(playResults).where(eq(playResults.playId, playId)))).toHaveLength(1);
		expect(await as(pending, (tx) => tx.select({ id: plays.id }).from(plays).where(eq(plays.groupId, groupId)))).toEqual([]);
		expect(await as(pending, (tx) => tx.select({ id: playResults.id }).from(playResults).where(eq(playResults.playId, playId)))).toEqual([]);
		expect(await as(outsider, (tx) => tx.select({ id: plays.id }).from(plays).where(eq(plays.groupId, groupId)))).toEqual([]);
		expect(await as(outsider, (tx) => tx.select({ id: playResults.id }).from(playResults).where(eq(playResults.playId, playId)))).toEqual([]);
	});

	it('does not let a member write plays or results they did not log', async (ctx) => {
		if (!canTestRls) ctx.skip();
		expect(await as(member, (tx) => tx.insert(plays).values({ groupId, gameId, loggedBy: member }).returning({ id: plays.id }))).toEqual([]);
		expect(await as(member, (tx) => tx.insert(playResults).values({ playId, userId: member, placement: 2 }).returning({ id: playResults.id }))).toEqual([]);
		expect(await as(member, (tx) => tx.delete(playResults).where(eq(playResults.playId, playId)).returning({ id: playResults.id }))).toEqual([]);
		expect(await as(owner, (tx) => tx.select({ id: playResults.id }).from(playResults).where(and(eq(playResults.playId, playId), eq(playResults.userId, member))))).toEqual([]);
		expect(await as(owner, (tx) => tx.insert(playResults).values({ playId, userId: member, placement: 2 }).returning({ id: playResults.id }))).toHaveLength(1);
	});
});
