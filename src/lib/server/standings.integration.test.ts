import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { createDb, type AppDb } from './db/client';
import { groups, plays, playResults } from './db/schema';
import { createPlay } from './plays';
import { listGroupStandings } from './standings';

const url = process.env.BGC_TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
suite('group standings queries', () => {
	let db: AppDb;
	let close: () => Promise<void>;
	const owner = '55000000-0000-4000-8000-000000000001';
	const member = '55000000-0000-4000-8000-000000000002';
	const newcomer = '55000000-0000-4000-8000-000000000003';
	const outsider = '55000000-0000-4000-8000-000000000004';
	const pending = '55000000-0000-4000-8000-000000000005';
	let groupId: string;
	let otherGroupId: string;
	let gameId: string;
	beforeAll(async () => {
		if (!url) return;
		({ db, close } = createDb(url));
		await db.execute(sql`delete from groups where name like 'Standings query test%'`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${member}, ${newcomer}, ${outsider}, ${pending})`);
		await db.execute(sql`insert into auth.users (id, email) values (${owner}, 'standings-owner@example.test'), (${member}, 'standings-member@example.test'), (${newcomer}, 'standings-new@example.test'), (${outsider}, 'standings-outsider@example.test'), (${pending}, 'standings-pending@example.test')`);
		groupId = (await db.insert(groups).values({ name: 'Standings query test', ownerId: owner, inviteCode: 'STATQU01' }).returning({ id: groups.id }))[0].id;
		otherGroupId = (await db.insert(groups).values({ name: 'Standings query test other', ownerId: owner, inviteCode: 'STATQU02' }).returning({ id: groups.id }))[0].id;
		await db.execute(sql`insert into group_members (group_id, user_id, role, status) values
			(${groupId}, ${owner}, 'owner', 'active'), (${groupId}, ${member}, 'member', 'active'),
			(${groupId}, ${newcomer}, 'member', 'active'), (${groupId}, ${pending}, 'member', 'pending'),
			(${otherGroupId}, ${owner}, 'owner', 'active'), (${otherGroupId}, ${outsider}, 'member', 'active')`);
		gameId = (await db.execute<{ id: string }>(sql`select id from games limit 1`))[0].id;
	});
	afterAll(async () => {
		if (!url) return;
		await db.execute(sql`delete from groups where name like 'Standings query test%'`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${member}, ${newcomer}, ${outsider}, ${pending})`);
		await close();
	});

	it('derives both players’ stats from two plays in opposite orders and ignores another group', async () => {
		await createPlay(db, owner, groupId, { gameId, playedAt: '2026-12-01', notes: null, results: [{ userId: owner, placement: 1, score: null }, { userId: member, placement: 2, score: null }] });
		await createPlay(db, member, groupId, { gameId, playedAt: '2026-12-02', notes: null, results: [{ userId: member, placement: 1, score: null }, { userId: owner, placement: 2, score: null }] });
		await createPlay(db, owner, otherGroupId, { gameId, playedAt: '2026-12-10', notes: null, results: [{ userId: owner, placement: 1, score: null }, { userId: outsider, placement: 2, score: null }] });
		const before = await listGroupStandings(db, owner, groupId);
		expect(before.map(({ email, plays: count, wins, winRate, secondPlaces, currentStreak }) => ({ email, count, wins, winRate, secondPlaces, currentStreak }))).toEqual([
			{ email: 'standings-member@example.test', count: 2, wins: 1, winRate: 0.5, secondPlaces: 1, currentStreak: 1 },
			{ email: 'standings-owner@example.test', count: 2, wins: 1, winRate: 0.5, secondPlaces: 1, currentStreak: 0 },
			{ email: 'standings-new@example.test', count: 0, wins: 0, winRate: 0, secondPlaces: 0, currentStreak: 0 }
		]);
		await createPlay(db, member, groupId, { gameId, playedAt: '2026-12-03', notes: null, results: [{ userId: member, placement: 1, score: null }, { userId: owner, placement: 2, score: null }] });
		const after = await listGroupStandings(db, owner, groupId);
		expect(after.find((row) => row.userId === member)).toMatchObject({ wins: 2, secondPlaces: 1, currentStreak: 2, winRate: 2 / 3 });
		expect(after.find((row) => row.userId === owner)).toMatchObject({ wins: 1, secondPlaces: 2, currentStreak: 0, winRate: 1 / 3 });
		expect(await listGroupStandings(db, owner, otherGroupId)).toEqual(expect.arrayContaining([
			expect.objectContaining({ userId: outsider, wins: 0, secondPlaces: 1, currentStreak: 0 }),
			expect.objectContaining({ userId: owner, wins: 1, currentStreak: 1 })
		]));
	});

	it('returns no standings to pending invitees, non-members or unknown groups', async () => {
		expect(await listGroupStandings(db, pending, groupId)).toEqual([]);
		expect(await listGroupStandings(db, outsider, groupId)).toEqual([]);
		expect(await listGroupStandings(db, '55000000-0000-4000-8000-000000000099', groupId)).toEqual([]);
		expect(await listGroupStandings(db, owner, '55000000-0000-4000-8000-000000000099')).toEqual([]);
	});

	it('computes from the results rows on each read, without storing standings', async () => {
		const before = await listGroupStandings(db, member, groupId);
		await db.execute(sql`delete from play_results where play_id in (select id from plays where group_id = ${groupId} and played_at = '2026-12-03T00:00:00.000Z')`);
		const after = await listGroupStandings(db, member, groupId);
		expect(before.find((row) => row.userId === member)?.wins).toBe(2);
		expect(after.find((row) => row.userId === member)?.wins).toBe(1);
		// The player has no later result, so the last remaining win is their current streak.
		expect(after.find((row) => row.userId === member)?.currentStreak).toBe(1);
	});
	});
