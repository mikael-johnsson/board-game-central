import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import StandingsTable from './standings-table.svelte';
import type { StandingRow } from '#lib/server/standings';

const rows: StandingRow[] = [
	{ userId: '00000000-0000-4000-8000-000000000001', email: 'alice@example.test', plays: 4, wins: 3, winRate: 0.75, secondPlaces: 1, currentStreak: 2 },
	{ userId: '00000000-0000-4000-8000-000000000002', email: null, plays: 4, wins: 0, winRate: 0, secondPlaces: 0, currentStreak: 0 }
];

describe('StandingsTable', () => {
	it('renders the four stats, a scrollable table wrapper and a labeled win-rate bar for each row', () => {
		const { body } = render(StandingsTable, { props: { standings: rows, totalPlays: 4 } });
		expect(body).toContain('alice@example.test');
		expect(body).toContain('75%');
		expect(body).toContain('width: 75%;');
		expect(body).toContain('On a run');
		expect(body).toContain('Player 00000000');
		expect(body).toContain('No active win streak');
		expect(body).toContain('Derived standings from 4 recorded plays');
		expect(body).toContain('<th scope="col"');
		expect(body).toContain('overflow-x-auto');
	});

	it('shows an explanatory empty state instead of a zero-play table', () => {
		const { body } = render(StandingsTable, { props: { standings: rows, totalPlays: 0 } });
		expect(body).toContain('The table is level until the first play.');
		expect(body).toContain('Log a game night');
		expect(body).not.toContain('<table');
	});
});
