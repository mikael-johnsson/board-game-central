import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import { getTableName } from 'drizzle-orm';
import { createDb, type AppDb } from './db/client';
import { groupInvites, groupMembers, plays, playResults, profiles } from './db/schema';
import { createGroup, listMembers, removeMember } from './groups';
import { listGroupStandings } from './standings';
import { createPlay, listPlays, PlayError, type PlayInput } from './plays';

const url = process.env.BGC_TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
suite('play persistence and membership', () => {
	let db: AppDb;
	let close: () => Promise<void>;
	const owner = '52000000-0000-4000-8000-000000000001';
	const member = '52000000-0000-4000-8000-000000000002';
	const outsider = '52000000-0000-4000-8000-000000000003';
	const pending = '52000000-0000-4000-8000-000000000004';
	const groupName = 'Play integration test';
	const gameName = 'Play integration game';
	let groupId: string;
	let gameId: string;
	let secondGameId: string;
	const today = new Date().toISOString().slice(0, 10);
	const entry = (results: PlayInput['results'], overrides: Partial<PlayInput> = {}): PlayInput => ({
		gameId, playedAt: today, notes: 'Final round', results, ...overrides
	});

	beforeAll(async () => {
		if (!url) return;
		({ db, close } = createDb(url));
		await db.execute(sql`delete from plays where group_id in (select id from groups where name = ${groupName})`);
		await db.execute(sql`delete from groups where name = ${groupName}`);
		await db.execute(sql`delete from group_members where user_id in (${owner}, ${member}, ${outsider}, ${pending})`);
		await db.execute(sql`delete from group_invites where email in ('play-owner@example.test', 'play-member@example.test', 'play-outsider@example.test', 'play-pending@example.test')`);
		await db.execute(sql`delete from games where slug = 'play-integration-game'`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${member}, ${outsider}, ${pending})`);
		await db.execute(sql`insert into auth.users (id, email) values (${owner}, 'play-owner@example.test'), (${member}, 'play-member@example.test'), (${outsider}, 'play-outsider@example.test'), (${pending}, 'play-pending@example.test')`);
		[gameId, secondGameId] = (await db.execute<{ id: string }>(sql`insert into games (name, slug) values (${gameName}, 'play-integration-game'), (${`${gameName} two`}, 'play-integration-game-two') returning id`)).map((row) => row.id);
		groupId = (await createGroup(db, owner, groupName)).id;
		await db.insert(groupMembers).values({ groupId, userId: member, status: 'active' });
		await db.insert(groupMembers).values({ groupId, userId: pending, status: 'pending' });
		await db.insert(groupInvites).values({ groupId, email: 'play-pending@example.test', invitedBy: owner, status: 'pending' });
	});
	afterAll(async () => {
		if (!url) return;
		await db.execute(sql`delete from games where slug in ('play-integration-game', 'play-integration-game-two')`);
		await db.execute(sql`delete from groups where name = ${groupName}`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${member}, ${outsider}, ${pending})`);
		await close();
	});

	async function counts() {
		const [row] = await db.execute<{ plays: number; results: number }>(sql`select
			(select count(*)::int from plays where group_id = ${groupId}) as plays,
			(select count(*)::int from play_results r join plays p on p.id = r.play_id where p.group_id = ${groupId}) as results`);
		return row;
	}

	it('records a complete play atomically with scores, shared ranks and exact timestamps', async () => {
		const { id } = await createPlay(db, owner, groupId, entry([
			{ userId: owner, placement: 1, score: 42 }, { userId: member, placement: 1, score: 42 }
		], { playedAt: '2026-12-15' }));
		const [stored] = await db.select().from(plays).where(sql`id = ${id}`);
		expect(stored).toMatchObject({ groupId, gameId, loggedBy: owner, notes: 'Final round' });
		expect(stored.playedAt.toISOString()).toBe('2026-12-15T00:00:00.000Z');
		const results = await db.select().from(playResults).where(sql`play_id = ${id}`);
		expect(results).toHaveLength(2);
		expect(results.map(({ userId, placement, score, isWin }) => ({ userId, placement, score, isWin }))).toEqual(expect.arrayContaining([
			{ userId: owner, placement: 1, score: 42, isWin: true }, { userId: member, placement: 1, score: 42, isWin: true }
		]));
		const history = await listPlays(db, member, groupId);
		expect(history[0]).toMatchObject({ id, gameName, gameSlug: 'play-integration-game', notes: 'Final round', loggedBy: owner });
		expect(history[0].results.map(({ email, placement, score }) => ({ email, placement, score }))).toEqual(expect.arrayContaining([
			{ email: 'play-owner@example.test', placement: 1, score: 42 }, { email: 'play-member@example.test', placement: 1, score: 42 }
		]));
	});

	it('stores null scores and excludes other groups and pending invitees from history', async () => {
		const { id } = await createPlay(db, member, groupId, entry([{ userId: member, placement: 1, score: null }]));
		expect((await listPlays(db, owner, groupId))[0]).toMatchObject({ id, results: [{ userId: member, score: null, placement: 1 }] });
		expect(await listPlays(db, pending, groupId)).toEqual([]);
		expect(await listPlays(db, outsider, groupId)).toEqual([]);
		const otherGroup = await createGroup(db, owner, 'Other play integration group');
		try {
			await createPlay(db, owner, otherGroup.id, entry([{ userId: owner, placement: 1, score: 10 }]));
			expect(await listPlays(db, owner, otherGroup.id)).toHaveLength(1);
			expect((await listPlays(db, owner, groupId)).map((play) => play.id)).not.toContain((await listPlays(db, owner, otherGroup.id))[0].id);
			expect((await listPlays(db, member, groupId)).map((play) => play.id)).not.toContain((await listPlays(db, owner, otherGroup.id))[0].id);
		} finally {
			await db.execute(sql`delete from groups where id = ${otherGroup.id}`);
		}
	});

	it('rejects non-members, pending invitees, inactive loggers and inactive or foreign participants without writing', async () => {
		const before = await counts();
		const valid = entry([{ userId: owner, placement: 1, score: 10 }]);
		for (const user of [outsider, pending]) {
			await expect(createPlay(db, user, groupId, valid)).rejects.toMatchObject({ code: 'forbidden' });
			await expect(createPlay(db, owner, groupId, entry([{ userId: user, placement: 1, score: null }]))).rejects.toMatchObject({ code: 'invalid' });
		}
		const other = await createGroup(db, outsider, 'Other play membership test');
		try {
			await expect(createPlay(db, owner, groupId, entry([{ userId: outsider, placement: 1, score: null }]))).rejects.toMatchObject({ code: 'invalid' });
			await expect(createPlay(db, owner, groupId, entry([{ userId: owner, placement: 1, score: null }, { userId: member, placement: 2, score: null }], { gameId: other.id }))).rejects.toMatchObject({ code: 'invalid' });
			await createPlay(db, owner, groupId, entry([{ userId: owner, placement: 1, score: null }]));
			await expect(createPlay(db, outsider, groupId, valid)).rejects.toMatchObject({ code: 'forbidden' });
		} finally {
			await db.execute(sql`delete from groups where id = ${other.id}`);
		}
		expect(await counts()).toEqual({ plays: before.plays + 1, results: before.results + 1 });
		await expect(createPlay(db, owner, '52000000-0000-4000-8000-000000000099', valid)).rejects.toMatchObject({ code: 'group_not_found' });
		expect(await counts()).toEqual({ plays: before.plays + 1, results: before.results + 1 });
	});

	it('rejects invalid ranks and duplicate participants before writing and after an active participant is removed', async () => {
		const before = await counts();
		for (const results of [
			[{ userId: owner, placement: 2, score: null }],
			[{ userId: owner, placement: 1, score: null }, { userId: member, placement: 3, score: null }],
			[{ userId: owner, placement: 1, score: null }, { userId: owner, placement: 2, score: null }]
		]) await expect(createPlay(db, owner, groupId, entry(results))).rejects.toMatchObject({ code: 'invalid' });
		expect(await counts()).toEqual(before);
		expect(await removeMember(db, owner, groupId, member)).toBe('removed');
		await expect(createPlay(db, member, groupId, entry([{ userId: member, placement: 1, score: null }]))).rejects.toMatchObject({ code: 'forbidden' });
		await expect(createPlay(db, owner, groupId, entry([{ userId: owner, placement: 1, score: null }, { userId: member, placement: 2, score: null }]))).rejects.toMatchObject({ code: 'invalid' });
		expect(await counts()).toEqual(before);
	});

	it('rolls back the play if the results insert fails and maps the failure to an unavailable mutation', async () => {
		const before = await counts();
		const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
		try {
			const tx = db.transaction.bind(db);
			const failingDb = Object.assign(Object.create(db), {
				transaction: (fn: Parameters<typeof tx>[0]) => tx(async (realTx) => {
					const insert = realTx.insert.bind(realTx);
					return fn(Object.assign(Object.create(realTx), {
						insert: (table: Parameters<typeof insert>[0]) => {
							const builder = insert(table);
							if (getTableName(table) !== 'play_results') return builder;
							return Object.assign(Object.create(builder), {
								values: () => Promise.reject(new Error('simulated result failure'))
							});
						}
					}) as typeof realTx);
				})
			}) as AppDb;
			await expect(createPlay(failingDb, owner, groupId, entry([{ userId: owner, placement: 1, score: 15 }]))).rejects.toMatchObject({ code: 'unavailable' });
		} finally {
			errorLog.mockRestore();
		}
		expect(await counts()).toEqual(before);
		await expect(createPlay(db, owner, groupId, entry([{ userId: owner, placement: 1, score: 15 }]))).resolves.toHaveProperty('id');
		expect(await counts()).toEqual({ plays: before.plays + 1, results: before.results + 1 });
	});

	it('serializes logging with member removal and fails cleanly when the group disappears', async () => {
		const temp = await createGroup(db, owner, 'Concurrent play test');
		await db.insert(groupMembers).values({ groupId: temp.id, userId: member, status: 'active' });
		const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
		try {
			await db.transaction(async (holder) => {
				await holder.select({ id: groupMembers.id }).from(groupMembers).where(sql`group_id = ${temp.id} and user_id = ${member} and status = 'active'`).for('update');
				const remove = removeMember(db, owner, temp.id, member);
				const logging = createPlay(db, member, temp.id, { gameId, playedAt: today, notes: '', results: [{ userId: member, placement: 1, score: null }] });
				// Both writers must wait for the membership lock, not finish against a stale read.
				const pending = await Promise.race([remove.then(() => 'remove'), logging.then(() => 'log'), new Promise<'pending'>((resolve) => setTimeout(() => resolve('pending'), 250))]);
				expect(pending).toBe('pending');
				void remove.catch(() => {});
				void logging.catch(() => {});
			});
			// Whichever acquired the lock first, a committed play has all its results and a removed player has no play.
			const committed = await db.select().from(plays).where(sql`group_id = ${temp.id}`);
			for (const play of committed) {
				expect(await db.select().from(playResults).where(sql`play_id = ${play.id}`)).toHaveLength(1);
				expect((await db.select().from(groupMembers).where(sql`group_id = ${temp.id} and user_id = ${member}`))).toHaveLength(1);
			}
			await db.execute(sql`delete from groups where id = ${temp.id}`);
			await expect(createPlay(db, owner, temp.id, { gameId, playedAt: today, notes: '', results: [{ userId: owner, placement: 1, score: null }] })).rejects.toBeInstanceOf(PlayError);
			await expect(createPlay(db, owner, temp.id, { gameId, playedAt: today, notes: '', results: [{ userId: owner, placement: 1, score: null }] })).rejects.toMatchObject({ code: 'group_not_found' });
		} finally {
			errorLog.mockRestore();
			await db.execute(sql`delete from groups where id = ${temp.id}`);
		}
	});
});

suite('profile-backed display names', () => {
	it('uses usernames for plays, group members and standings, then falls back to email', async () => {
		const profileUrl = process.env.BGC_TEST_DATABASE_URL;
		if (!profileUrl) return;
		const owner = '56000000-0000-4000-8000-000000000001';
		const member = '56000000-0000-4000-8000-000000000002';
		const groupName = 'Profile display integration test';
		const { db, close } = createDb(profileUrl);
		try {
			await db.execute(sql`delete from groups where name = ${groupName}`);
			await db.execute(sql`delete from profiles where user_id in (${owner}, ${member})`);
			await db.execute(sql`delete from auth.users where id in (${owner}, ${member})`);
			await db.execute(sql`insert into auth.users (id, email) values (${owner}, 'profile-owner@example.test'), (${member}, 'profile-member@example.test')`);
			const game = (await db.execute<{ id: string }>(sql`select id from games limit 1`))[0].id;
			const group = await createGroup(db, owner, groupName);
			await db.insert(groupMembers).values({ groupId: group.id, userId: member, status: 'active' });
			await db.insert(profiles).values([{ userId: owner, username: 'TableHost' }, { userId: member, username: 'LuckyDice' }]);
			await createPlay(db, owner, group.id, { gameId: game, playedAt: '2026-12-16', notes: null, results: [{ userId: owner, placement: 1, score: 10 }, { userId: member, placement: 2, score: 8 }] });
			expect((await listPlays(db, owner, group.id))[0].loggerUsername).toBe('TableHost');
			expect((await listPlays(db, owner, group.id))[0].results.find((row) => row.userId === member)?.username).toBe('LuckyDice');
			expect((await listMembers(db, group.id)).find((row) => row.userId === owner)?.username).toBe('TableHost');
			expect((await listGroupStandings(db, owner, group.id)).find((row) => row.userId === member)?.username).toBe('LuckyDice');
			await db.execute(sql`delete from profiles where user_id = ${member}`);
			expect((await listGroupStandings(db, owner, group.id)).find((row) => row.userId === member)).toMatchObject({ username: null, email: 'profile-member@example.test' });
		} finally {
			await db.execute(sql`delete from groups where name = ${groupName}`);
			await db.execute(sql`delete from profiles where user_id in (${owner}, ${member})`);
			await db.execute(sql`delete from auth.users where id in (${owner}, ${member})`);
			await close();
		}
	});
});
