import { describe, expect, it } from 'vitest';
import {
	availableTags,
	HOUSE_RULE_TAG_LIMIT,
	matchingHouseRules,
	normalizeFilterTag,
	tagsInput,
	houseRuleInput
} from './house-rules';

const base = { gameId: 'game-1', authorId: 'user-1', body: 'A short original rule.' };
const rules = [
	{ id: '1', ...base, title: 'Draft two cards', tags: ['Draft', 'setup'], createdAt: new Date('2026-01-01'), updatedAt: new Date('2026-01-01') },
	{ id: '2', ...base, title: 'Shared board', tags: ['setup'], createdAt: new Date('2026-01-02'), updatedAt: new Date('2026-01-02') },
	{ id: '3', ...base, title: 'Speed play', tags: [], createdAt: new Date('2026-01-03'), updatedAt: new Date('2026-01-03') }
];

describe('house rule tags', () => {
	it('parses, deduplicates and preserves readable display casing', () => {
		expect(tagsInput.parse(' Draft, Setup, draft , Fast play ')).toEqual(['Draft', 'Setup', 'Fast play']);
	});

	it('normalizes tags for filtering and de-duplicates them for the filter list', () => {
		expect(normalizeFilterTag(' DRAFT ')).toBe('draft');
		expect(matchingHouseRules(rules, 'Setup').map((rule) => rule.id)).toEqual(['1', '2']);
		expect(availableTags(rules)).toEqual(['Draft', 'setup']);
	});

	it('ignores blank tags and rejects invalid, oversized or excessive lists', () => {
		expect(tagsInput.parse('')).toEqual([]);
		expect(tagsInput.parse(',,')).toEqual([]);
		expect(() => tagsInput.parse('bad_tag')).toThrow('letters, numbers, spaces');
		expect(() => tagsInput.parse('a'.repeat(25))).toThrow('24 characters or fewer');
		expect(() => tagsInput.parse(`${'a'.repeat(24)},`.repeat(10))).toThrow('short');
		expect(() => tagsInput.parse(Array.from({ length: HOUSE_RULE_TAG_LIMIT + 1 }, (_, i) => `tag ${i}`).join(','))).toThrow('at most 8 tags');
	});
});

describe('house rule validation', () => {
	it('accepts a complete original rule', () => {
		expect(houseRuleInput.parse({ title: ' Draft two cards ', body: ' Each player drafts two cards. ', tags: 'Draft' })).toEqual({
			title: 'Draft two cards',
			body: 'Each player drafts two cards.',
			tags: ['Draft']
		});
	});

	it.each([
		['', 'title (3+ characters)'],
		['ab', 'title (3+ characters)'],
		['a'.repeat(121), '120 characters or fewer']
	])('rejects an invalid title: %s', (title, message) => {
		expect(() => houseRuleInput.parse({ title, body: 'A valid original rule.', tags: '' })).toThrow(message);
	});

	it.each([
		['', '10+ characters'],
		['too short', '10+ characters'],
		['a'.repeat(1001), '1,000 characters or fewer']
	])('rejects an invalid body: %s', (body, message) => {
		expect(() => houseRuleInput.parse({ title: 'A valid title', body, tags: '' })).toThrow(message);
	});
});

describe('house rule filters', () => {
	it('returns all rules when no filter is selected and an empty list when the filter has no match', () => {
		expect(matchingHouseRules(rules, null)).toHaveLength(3);
		expect(matchingHouseRules(rules, 'no-match')).toEqual([]);
		expect(availableTags([])).toEqual([]);
	});
});
