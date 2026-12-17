import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import PlayLogCard from './play-log-card.svelte';

const play = {
	id: 'play',
	gameId: 'game',
	gameName: 'Terraforming Mars',
	gameSlug: 'terraforming-mars',
	playedAt: new Date('2026-12-10T00:00:00Z'),
	notes: null,
	loggedBy: 'first',
	loggerEmail: null,
	results: [
		{ userId: 'first', email: 'first@example.test', placement: 2, score: null },
		{ userId: 'second', email: 'second@example.test', placement: 1, score: null }
	]
};

describe('PlayLogCard', () => {
	it('sorts placements so the winner is first', () => {
		const { body } = render(PlayLogCard, { props: { play } });
		expect(body.indexOf('second@example.test')).toBeLessThan(body.indexOf('first@example.test'));
	});
});
