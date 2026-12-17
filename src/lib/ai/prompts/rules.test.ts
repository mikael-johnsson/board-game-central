import { describe, expect, it } from 'vitest';
import {
	buildQuestionPrompt,
	buildRuleSystemPrompt,
	citationExcerpt,
	citedCitations,
	formatPage,
	houseRuleToSource,
	NO_SOURCE_ANSWER,
	toCitation,
	type PromptSource
} from './rules';

const source: PromptSource = {
	id: 'chunk-1',
	documentId: 'doc-1',
	section: 'Action phase',
	pageFrom: 3,
	pageTo: 4,
	content: 'On your turn, you may take one action or pass. Passing ends your participation in the generation.',
	kind: 'official'
};

describe('buildRuleSystemPrompt', () => {
	it('names the game and demands source-only answers', () => {
		const prompt = buildRuleSystemPrompt({ name: 'Terraforming Mars' });
		expect(prompt).toContain('Terraforming Mars');
		expect(prompt).toContain('Use only the numbered sources');
		expect(prompt).toContain(NO_SOURCE_ANSWER);
	});

	it('demands own-words explanation, not pasted chunks', () => {
		const prompt = buildRuleSystemPrompt({ name: 'Terraforming Mars' });
		expect(prompt).toContain('Explain in your own words');
		expect(prompt).toContain('never a whole passage');
	});

	it('includes the edition note when present', () => {
		const prompt = buildRuleSystemPrompt({ name: 'Monopol', editionNote: 'Classic Swedish edition' });
		expect(prompt).toContain('Classic Swedish edition');
	});
});

describe('buildQuestionPrompt', () => {
	it('numbers and tags each source with its citation label', () => {
		const prompt = buildQuestionPrompt('What can I do on my turn?', [source]);
		expect(prompt).toContain('Question: What can I do on my turn?');
		expect(prompt).toContain('[1] Action phase · p. 3–4 · Official');
		expect(prompt).toContain('On your turn, you may take one action or pass.');
	});

	it('labels house rules separately from official text', () => {
		const house: PromptSource = { ...source, kind: 'house', section: null, pageFrom: null, pageTo: null };
		const prompt = buildQuestionPrompt('How do we start?', [house]);
		expect(prompt).toContain('[1] House rule · House rule');
	});

	it('gives a house rule source its title as the label', () => {
		const house = houseRuleToSource({ id: 'h1', title: 'Draft a card each', body: 'Everyone draws two cards.' });
		const prompt = buildQuestionPrompt('How do we draft?', [house]);
		expect(prompt).toContain('[1] Draft a card each · House rule');
		expect(prompt).toContain('Everyone draws two cards.');
	});

	it('maps a house rule to a citation with no document or page', () => {
		const citation = toCitation(
			houseRuleToSource({ id: 'h1', title: 'Draft a card each', body: 'Everyone draws two cards.' }),
			'game-1'
		);
		expect(citation).toMatchObject({
			gameId: 'game-1',
			documentId: null,
			section: 'Draft a card each',
			page: null,
			kind: 'house',
			title: 'Draft a card each'
		});
	});
});

describe('citations', () => {
	it('maps a chunk to the structured domain citation', () => {
		const citation = toCitation(source, 'game-1');
		expect(citation).toMatchObject({
			gameId: 'game-1',
			documentId: 'doc-1',
			section: 'Action phase',
			page: '3–4',
			kind: 'official',
			sourceChunkId: 'chunk-1',
			sourceHouseRuleId: null,
			excerptTruncated: false
		});
	});

	it('formats page ranges and single pages', () => {
		expect(formatPage(3, 4)).toBe('3–4');
		expect(formatPage(5, 5)).toBe('5');
		expect(formatPage(null, null)).toBeNull();
	});

	it('truncates the quote at a word boundary', () => {
		const excerpt = citationExcerpt('word '.repeat(100));
		expect(excerpt.quote.length).toBeLessThanOrEqual(221);
		expect(excerpt.quote.endsWith('…')).toBe(true);
		expect(excerpt.truncated).toBe(true);
		expect(citationExcerpt('Short quote.').truncated).toBe(false);
	});
});

describe('citedCitations', () => {
	it('keeps only citations the answer tagged, in answer order', () => {
		const citations = [1, 2, 3].map((n) =>
			toCitation({ ...source, documentId: `doc-${n}`, content: `Rule ${n}.` }, 'game-1')
		);
		const kept = citedCitations('First claim [3]. Second claim [1].', citations);
		expect(kept.map((c) => c.documentId)).toEqual(['doc-3', 'doc-1']);
	});

	it('falls back to all citations when the answer tagged none', () => {
		const citations = [toCitation(source, 'game-1')];
		expect(citedCitations('An answer without tags.', citations)).toEqual(citations);
	});

	it('ignores out-of-range tags', () => {
		const citations = [toCitation(source, 'game-1')];
		expect(citedCitations('Claim [9].', citations)).toEqual(citations);
	});
});
