import { describe, expect, it } from 'vitest';
import { calculateStandings, type StandingMember, type StandingPlay } from './standings';

const alice: StandingMember = { userId: '00000000-0000-4000-8000-000000000001', email: 'alice@example.test', status: 'active' };
const bob: StandingMember = { userId: '00000000-0000-4000-8000-000000000002', email: 'bob@example.test', status: 'active' };
const carol: StandingMember = { userId: '00000000-0000-4000-8000-000000000003', email: 'carol@example.test', status: 'active' };
const dave: StandingMember = { userId: '00000000-0000-4000-8000-000000000004', email: 'dave@example.test', status: 'active' };
const day = (date: string) => new Date(`${date}T00:00:00.000Z`);
let seq = 0;
function play(date: string, results: [StandingMember, number][], id = `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`): StandingPlay {
	return { id, playedAt: day(date), createdAt: day(date), results: results.map(([member, placement]) => ({ userId: member.userId, placement })) };
}
const byId = (rows: ReturnType<typeof calculateStandings>, member: StandingMember) => rows.find((row) => row.userId === member.userId)!;

describe('derived group standings', () => {
	it('returns every active member with zeroes when the group has no plays', () => {
		expect(calculateStandings([alice, bob, { ...carol, status: 'pending' }], [])).toEqual([
			{ userId: alice.userId, email: alice.email, username: null, plays: 0, wins: 0, winRate: 0, secondPlaces: 0, currentStreak: 0 },
			{ userId: bob.userId, email: bob.email, username: null, plays: 0, wins: 0, winRate: 0, secondPlaces: 0, currentStreak: 0 }
		]);
	});

	it('derives wins, seconds, and win rate over only the player’s participating plays', () => {
		const plays = [
			play('2026-12-01', [[alice, 1], [bob, 2]]),
			play('2026-12-02', [[alice, 2], [bob, 1]]),
			play('2026-12-03', [[alice, 1], [bob, 3]]),
			play('2026-12-04', [[bob, 2], [carol, 1]]),
			play('2026-12-05', [[bob, 1], [carol, 2]])
		];
		const rows = calculateStandings([alice, bob, carol, dave], plays);
		expect(byId(rows, alice)).toMatchObject({ plays: 3, wins: 2, secondPlaces: 1, winRate: 2 / 3, currentStreak: 1 });
		expect(byId(rows, bob)).toMatchObject({ plays: 5, wins: 2, secondPlaces: 2, winRate: 2 / 5, currentStreak: 1 });
		expect(byId(rows, carol)).toMatchObject({ plays: 2, wins: 1, secondPlaces: 1, winRate: 0.5, currentStreak: 0 });
		expect(byId(rows, dave)).toMatchObject({ plays: 0, wins: 0, secondPlaces: 0, winRate: 0, currentStreak: 0 });
		expect(rows.map((row) => row.userId)).toEqual([alice.userId, carol.userId, bob.userId, dave.userId]);
	});

	it('counts consecutive wins from the latest result and resets a non-winning player’s streak', () => {
		const rows = calculateStandings([alice, bob], [
			play('2026-12-01', [[alice, 3], [bob, 1]]),
			play('2026-12-02', [[alice, 1], [bob, 2]]),
			play('2026-12-03', [[alice, 1], [bob, 3]]),
			play('2026-12-04', [[alice, 1], [bob, 2]])
		]);
		expect(byId(rows, alice)).toMatchObject({ currentStreak: 3, wins: 3, secondPlaces: 0 });
		expect(byId(rows, bob)).toMatchObject({ currentStreak: 0, wins: 1, secondPlaces: 2 });
	});

	it('resets a streak when a player returns after a third-place result', () => {
		const rows = calculateStandings([alice], [play('2026-12-01', [[alice, 1]]), play('2026-12-02', [[alice, 3]]), play('2026-12-03', [[alice, 1]]), play('2026-12-04', [[alice, 1]])]);
		expect(byId(rows, alice)).toMatchObject({ plays: 4, wins: 3, secondPlaces: 0, currentStreak: 2 });
	});

	it('does not depend on the order of input plays and breaks date ties with createdAt, then id', () => {
		const older = play('2026-12-10', [[alice, 1], [bob, 2]], '00000000-0000-4000-8000-000000000091');
		const later = play('2026-12-10', [[alice, 2], [bob, 1]], '00000000-0000-4000-8000-000000000092');
		later.createdAt = new Date('2026-12-10T00:00:01.000Z');
		const newest = play('2026-12-10', [[alice, 1], [bob, 2]], '00000000-0000-4000-8000-000000000093');
		newest.createdAt = later.createdAt;
		const rows = calculateStandings([bob, alice], [newest, older, later]);
		expect(byId(rows, alice)).toMatchObject({ currentStreak: 1, wins: 2 });
		expect(byId(rows, bob)).toMatchObject({ currentStreak: 0, wins: 1 });
	});

	it('uses ascending ids for otherwise identical play timestamps', () => {
		const first = play('2026-12-10', [[alice, 1], [bob, 2]], '00000000-0000-4000-8000-000000000201');
		const last = play('2026-12-10', [[alice, 2], [bob, 1]], '00000000-0000-4000-8000-000000000202');
		const rows = calculateStandings([alice, bob], [last, first]);
		expect(byId(rows, alice)).toMatchObject({ currentStreak: 0, wins: 1, secondPlaces: 1 });
		expect(byId(rows, bob)).toMatchObject({ currentStreak: 1, wins: 1, secondPlaces: 1 });
	});

	it('counts shared first and second placements for every player at that rank', () => {
		const rows = calculateStandings([alice, bob, carol, dave], [play('2026-12-10', [[alice, 1], [bob, 1], [carol, 2], [dave, 2]])]);
		for (const member of [alice, bob]) expect(byId(rows, member)).toMatchObject({ wins: 1, secondPlaces: 0, winRate: 1, currentStreak: 1 });
		for (const member of [carol, dave]) expect(byId(rows, member)).toMatchObject({ wins: 0, secondPlaces: 1, winRate: 0, currentStreak: 0 });
	});

	it('does not let a stale stored win flag change the placement-derived result', () => {
		const row = play('2026-12-10', [[alice, 2], [bob, 1]]) as StandingPlay & { isWin?: boolean };
		row.isWin = true;
		const rows = calculateStandings([alice, bob], [row]);
		expect(byId(rows, alice)).toMatchObject({ wins: 0, secondPlaces: 1 });
		expect(byId(rows, bob)).toMatchObject({ wins: 1, secondPlaces: 0 });
	});

	it('does not mutate the input rows and breaks equal records deterministically', () => {
		const plays = [play('2026-12-10', [[bob, 1], [alice, 1]])];
		const rows = calculateStandings([bob, alice], plays);
		expect(rows.map((row) => row.email)).toEqual([alice.email, bob.email]);
		expect(plays[0].results.map((result) => result.userId)).toEqual([bob.userId, alice.userId]);
		expect(calculateStandings([alice], [{ ...play('2026-12-10', []), results: [] }])[0]).toMatchObject({ plays: 0, winRate: 0 });
	});
});
