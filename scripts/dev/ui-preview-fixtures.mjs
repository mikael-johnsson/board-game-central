// Loaded through Vite so Svelte components resolve aliases and SSR correctly.
import Game from '../../src/routes/games/[slug]/+page.svelte';
import { game, user, members, group, standings, plays, chat, groupBase, gameBase } from './ui-preview-data.mjs';
import Group from '../../src/routes/groups/[id]/+page.svelte';
export const components = {
	'/src/routes/games/[slug]/+page.svelte': Game,
	'/src/routes/groups/[id]/+page.svelte': Group
};

export const fixtures = {
	'game-empty': { route: '/src/routes/games/[slug]/+page.svelte', props: { data: gameBase, form: null } },
	'game-long': { route: '/src/routes/games/[slug]/+page.svelte', props: { data: { ...gameBase, documents: [{ id: 'document', title: 'The complete annotated rulebook for Terraforming Mars', status: 'ready', createdAt: new Date(), chunkCount: 127 }], chat, houseRuleCount: 1, houseRuleTags: ['Setup'], houseRules: [{ id: 'rule', title: 'A house rule with a title long enough to wrap at a narrow width', body: 'Choose one card from your own deck before the starting hand is dealt.\nEach player resolves the card before the next player reveals theirs.', authorId: user.id, tags: ['Setup', 'Starting players'] }] }, form: null } },
	'group-empty': { route: '/src/routes/groups/[id]/+page.svelte', props: { data: groupBase, form: null } },
	'group-filled': { route: '/src/routes/groups/[id]/+page.svelte', props: { data: { ...groupBase, plays, standings }, form: null } },
	'group-errors': { route: '/src/routes/groups/[id]/+page.svelte', props: { data: { ...groupBase, games: [], playsError: true, standingsError: true }, form: null } },
	'group-pending': { route: '/src/routes/groups/[id]/+page.svelte', props: { data: { ...groupBase, group: { ...group, role: 'member', status: 'pending' }, isOwner: false, members: [] }, form: null } }
};
