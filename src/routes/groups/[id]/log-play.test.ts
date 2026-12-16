import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlay, listPlays, PlayError, playInput } from '#lib/server/plays';
import { actions, load } from './+page.server';

const { getDb } = vi.hoisted(() => ({ getDb: vi.fn(() => ({ query: { games: { findMany: async () => [{ id: game, name: 'Monopol' }] } } })) }));
vi.mock('#lib/server/db', () => ({ getDb }));
vi.mock('#lib/server/plays', async (importOriginal) => {
	const original = await importOriginal<typeof import('#lib/server/plays')>();
	return { ...original, createPlay: vi.fn(original.createPlay), listPlays: vi.fn(original.listPlays) };
});
vi.mock('#lib/server/groups', async (importOriginal) => {
	const original = await importOriginal<typeof import('#lib/server/groups')>();
	return { ...original, getGroupForUser: vi.fn(), listMembers: vi.fn(), listInvites: vi.fn() };
});
vi.mock('#lib/server/standings', async (importOriginal) => {
	const original = await importOriginal<typeof import('#lib/server/standings')>();
	return { ...original, listGroupStandings: vi.fn(original.listGroupStandings) };
});
import { getGroupForUser, listMembers, listInvites } from '#lib/server/groups';
import { listGroupStandings } from '#lib/server/standings';

const user = '53000000-0000-4000-8000-000000000001';
const player = '53000000-0000-4000-8000-000000000002';
const game = '53000000-0000-4000-8000-000000000010';
const group = '53000000-0000-4000-8000-000000000020';
const entry = () => {
	const body = new FormData();
	body.set('gameId', game);
	body.set('playedAt', '2026-12-16');
	body.set('notes', 'Final round');
	body.set('participantId', user);
	body.set(`placement-${user}`, '1');
	body.set(`score-${user}`, '12');
	return body;
};
const context = (body: FormData, authenticated = true) => ({
	request: new Request('http://localhost/groups/id?/logPlay', { method: 'POST', body }),
	params: { id: group },
	locals: authenticated ? { user: { id: user }, supabaseConfigured: true } : { user: null, supabaseConfigured: true },
	url: new URL('http://localhost/groups/id')
}) as never;
const run = (body: FormData, authenticated = true) => actions.logPlay(context(body, authenticated));
const groupFor = { groupId: group, name: 'Thursday table', ownerId: user, inviteCode: 'TESTCODE', createdAt: new Date(), role: 'owner' as const, status: 'active' as const };

beforeEach(() => {
	vi.mocked(createPlay).mockReset().mockResolvedValue({ id: '53000000-0000-4000-8000-000000000099' });
	vi.mocked(listPlays).mockReset().mockResolvedValue([]);
	vi.mocked(listGroupStandings).mockReset().mockResolvedValue([]);
	vi.mocked(getGroupForUser).mockReset().mockResolvedValue(groupFor);
	vi.mocked(listMembers).mockReset().mockResolvedValue([{ userId: user, email: 'owner@example.test', role: 'owner', status: 'active', joinedAt: new Date() }]);
	vi.mocked(listInvites).mockReset().mockResolvedValue([]);
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('group play action', () => {
	it('rejects anonymous submissions before parsing the form', async () => {
		expect(await run(new FormData(), false)).toMatchObject({ status: 401, data: { play: 'Sign in to log a play.' } });
		expect(createPlay).not.toHaveBeenCalled();
	});

	it('validates the form and passes a complete parsed entry to the server module', async () => {
		const response = await run(entry());
		expect(response).toMatchObject({ playSuccess: 'Play saved.' });
		expect(createPlay).toHaveBeenCalledWith(expect.objectContaining({ query: expect.any(Object) }), user, group, playInput.parse({ gameId: game, playedAt: '2026-12-16', notes: 'Final round', results: [{ userId: user, placement: '1', score: '12' }] }));
	});

	it('returns validation feedback and retains all raw fields, including unselected participants', async () => {
		const body = entry();
		body.set(`placement-${user}`, '3');
		body.set(`score-${user}`, 'abc');
		const response = await run(body);
		expect(response).toMatchObject({ status: 400, data: { play: expect.any(String), playValues: { gameId: game, playedAt: '2026-12-16', notes: 'Final round', results: [{ userId: user, placement: '3', score: 'abc' }] } } });
		expect(createPlay).not.toHaveBeenCalled();
	});

	it.each([
		[{ code: 'forbidden', message: 'Only active members can log plays.' }, 403],
		[{ code: 'group_not_found', message: 'This group no longer exists.' }, 404],
		[{ code: 'invalid', message: 'Every participant must be an active member of this group.' }, 400],
		[{ code: 'unavailable', message: 'Could not save this play right now. Your entries are still here; try again.' }, 503]
	] as const)('turns a %s play failure into a failed mutation that keeps the form', async (problem, status) => {
		vi.mocked(createPlay).mockRejectedValue(new PlayError(problem.code, problem.message));
		const response = await run(entry());
		expect(response).toMatchObject({ status, data: { play: problem.message, playValues: { gameId: game, notes: 'Final round', results: [{ userId: user, placement: '1', score: '12' }] } } });
	});

	it('turns an unexpected database error into a generic failure, not an internal message', async () => {
		vi.mocked(createPlay).mockRejectedValue(new Error('password authentication failed for secret-role'));
		const response = await run(entry());
		expect(response).toMatchObject({ status: 503, data: { play: 'Could not save this play right now. Your entries are still here; try again.' } });
		expect(JSON.stringify(response)).not.toContain('password');
	});
});

describe('group play load', () => {
	it('loads history and entry choices only for an active member', async () => {
		const result = await load(context(new FormData()));
		expect(listPlays).toHaveBeenCalledWith(expect.objectContaining({ query: expect.any(Object) }), user, group);
		expect(listGroupStandings).toHaveBeenCalledWith(expect.objectContaining({ query: expect.any(Object) }), user, group);
		expect(result).toMatchObject({ plays: [], playsError: false, standings: [], standingsError: false, members: [{ userId: user }], games: [{ id: game, name: 'Monopol' }] });
	});

	it('hides the log and history when the membership is pending or history fails', async () => {
		vi.mocked(getGroupForUser).mockResolvedValue({ ...groupFor, status: 'pending', role: 'member' });
		const pending = await load(context(new FormData()));
		expect(listPlays).not.toHaveBeenCalled();
		expect(listGroupStandings).not.toHaveBeenCalled();
		expect(pending).toMatchObject({ plays: [], standings: [], standingsError: false, members: [], games: [] });
		vi.mocked(getGroupForUser).mockResolvedValue(groupFor);
		vi.mocked(listPlays).mockRejectedValue(new Error('offline'));
		const failed = await load(context(new FormData()));
		expect(failed).toMatchObject({ plays: [], playsError: true });
	});

	it('returns an error state instead of zeroes when the standings query fails', async () => {
		vi.mocked(listGroupStandings).mockRejectedValue(new Error('database offline'));
		const result = await load(context(new FormData()));
		expect(result).toMatchObject({ standings: [], standingsError: true });
	});
});
