import { describe, expect, it } from 'vitest';
import { playInput, PlayError, playTimestamp, validatePlayResults } from './plays';

const one = '51000000-0000-4000-8000-000000000001';
const two = '51000000-0000-4000-8000-000000000002';
const game = '51000000-0000-4000-8000-000000000010';
const raw = (results: { userId: string; placement?: unknown; score?: unknown }[]) => ({
	gameId: game, playedAt: '2026-12-16', notes: '', results
});
const valid = (results: { userId: string; placement?: unknown; score?: unknown }[]) =>
	validatePlayResults(results.map((result) => ({ ...result, placement: result.placement as string | number | undefined, score: result.score as string | number | undefined }))).map((issue) => issue.message);

describe('play validation', () => {
	it('accepts a complete entry with scores, including zero and no notes', () => {
		expect(playInput.parse(raw([{ userId: one, placement: '1', score: '105' }, { userId: two, placement: '2', score: '0' }]))).toMatchObject({
			playedAt: '2026-12-16', notes: null, results: [{ userId: one, placement: 1, score: 105 }, { userId: two, placement: 2, score: 0 }]
		});
		expect(valid([{ userId: one, placement: '1', score: '' }])).toEqual([]);
		expect(valid([{ userId: one, placement: '1', score: '0' }])).toEqual([]);
	});

	it('allows a shared winning rank and a shared lower rank without changing either placement', () => {
		const results = [{ userId: one, placement: '1' }, { userId: two, placement: '1' }];
		expect(valid(results)).toEqual([]);
		expect(playInput.parse(raw(results)).results.map((result) => result.placement)).toEqual([1, 1]);
		const three = '51000000-0000-4000-8000-000000000003';
		expect(valid([...results, { userId: three, placement: 2 }])).toEqual([]);
	});

	it('requires at least one participant and rejects duplicate participants', () => {
		expect(playInput.safeParse(raw([])).success).toBe(false);
		expect(valid([])).toContain('Choose at least one participant.');
		expect(valid([{ userId: one, placement: '1' }, { userId: one, placement: '2' }])).toContain('Each participant can appear only once.');
	});

	it.each([
		[['2', '3'], 'A play needs a winner at placement 1.'],
		[['1', '3'], 'Use consecutive placements starting at 1. Shared placements are allowed.'],
		[['0', '1'], 'Enter a whole placement from 1 to 20.'],
		[['-1', '1'], 'Enter a whole placement from 1 to 20.'],
		[['1.5', '2'], 'Enter a whole placement from 1 to 20.'],
		[['1e2', '2'], 'Enter a whole placement from 1 to 20.'],
		[['abc', '2'], 'Enter a whole placement from 1 to 20.'],
		[['', '2'], 'Enter a whole placement from 1 to 20.'],
		[['21', '1'], 'Enter a whole placement from 1 to 20.']
	])('rejects invalid placements %j without silently fixing them', (placements, error) => {
		const ids = placements.map((_, i) => `51000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`);
		const issues = valid(ids.map((userId, i) => ({ userId, placement: placements[i] })));
		expect(issues.join(' ')).toContain(error);
	});

	it.each(['-1', '1.5', '1e3', '1000001', 'abc', '9007199254740993'])('rejects invalid score %j', (score) => {
		expect(valid([{ userId: one, placement: '1', score }]).join(' ')).toContain('Enter a whole score from 0 to 1,000,000, or leave it blank.');
	});

	it('validates the game, calendar date, note length, and participant limit at the input boundary', () => {
		expect(playInput.safeParse({ ...raw([{ userId: one, placement: '1' }]), gameId: 'nope' }).success).toBe(false);
		for (const playedAt of ['', '2026-02-30', '2026-13-01', '16/12/2026', '2026-12-16T10:00']) {
			expect(playInput.safeParse({ ...raw([{ userId: one, placement: '1' }]), playedAt }).success).toBe(false);
		}
		expect(playInput.safeParse({ ...raw([{ userId: one, placement: '1' }]), notes: 'a'.repeat(501) }).success).toBe(false);
		const many = Array.from({ length: 21 }, (_, i) => ({ userId: `51000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, placement: String(i + 1) }));
		expect(valid(many)).toContain('Keep a play to 20 participants or fewer.');
	});

	it('maps a calendar date to UTC midnight and rejects rollover dates', () => {
		expect(playTimestamp('2026-12-16').toISOString()).toBe('2026-12-16T00:00:00.000Z');
		expect(playTimestamp('2028-02-29').toISOString()).toBe('2028-02-29T00:00:00.000Z');
		expect(() => playTimestamp('2026-02-29')).toThrow(PlayError);
	});
});
