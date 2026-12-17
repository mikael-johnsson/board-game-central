export const game = {
	id: 'game', slug: 'terraforming-mars', name: 'Terraforming Mars', minPlayers: 1,
	maxPlayers: 5, playtimeMinutes: 120, publisher: 'FryxGames', year: 2016,
	editionNote: 'Base game, FryxGames edition (not the 2024 Prelude 2 reprint)'
};
export const user = { id: 'user', email: 'mikael@example.com' };
export const member = (id, email) => ({ userId: id, email, role: id === user.id ? 'owner' : 'member', status: 'active' });
export const members = [member(user.id, user.email), member('anna', 'anna@example.com'), member('jules', 'jules@example.com')];
export const group = { groupId: 'group', id: 'group', name: 'Thursday Night Crew', ownerId: user.id, role: 'owner', status: 'active', inviteCode: 'ABCD2345' };
export const standings = [
	{ userId: user.id, email: user.email, plays: 2, wins: 2, winRate: 1, secondPlaces: 0, currentStreak: 2 },
	{ userId: 'anna', email: 'anna@example.com', plays: 2, wins: 1, winRate: 0.5, secondPlaces: 1, currentStreak: 0 },
	{ userId: 'jules', email: 'jules@example.com', plays: 2, wins: 0, winRate: 0, secondPlaces: 1, currentStreak: 0 }
];
export const plays = [
	{ id: 'latest', gameId: game.id, gameName: game.name, gameSlug: game.slug, playedAt: new Date('2026-12-10T00:00:00Z'), notes: 'The final round went long, and the last generation came down to the tiebreaker.', loggedBy: user.id, loggerEmail: user.email, results: [
		{ userId: user.id, email: user.email, placement: 1, score: 76 },
		{ userId: 'anna', email: 'anna@example.com', placement: 2, score: 70 },
		{ userId: 'jules', email: 'jules@example.com', placement: 3, score: 68 }
	] }
];
export const chat = { threadId: 'thread', messages: [
	{ id: 'question', role: 'user', content: 'AveryveryveryveryveryveryveryveryveryverylongunbrokenquestionaboutPreludecards?', citations: [] },
	{ id: 'answer', role: 'assistant', content: 'Choose your corporation first, then resolve Prelude cards one at a time.\n\nThe rulebook distinguishes this from buying project cards later.', citations: [
		{ gameId: game.id, kind: 'official', quote: 'Reveal your Prelude cards and play them one at a time.', section: 'Setup: Preludes', page: '8', documentId: 'document' },
		{ gameId: game.id, kind: 'house', quote: 'Prelude cards are revealed after corporations.', title: 'Deal Prelude cards first', section: 'Deal Prelude cards first', page: null, documentId: null }
	] }
] };

export const groupBase = { user, group, isOwner: true, members, games: [{ id: game.id, name: game.name }], plays: [], playsError: false, standings: [], standingsError: false, invites: [] };
export const gameBase = { game, user, form: null, documents: [], embedder: 'mock', chat: { threadId: null, messages: [] }, houseRules: [], houseRuleCount: 0, houseRuleTags: [], selectedTag: null };
