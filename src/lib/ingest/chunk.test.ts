import { describe, expect, it } from 'vitest';
import { chunkRulebookText } from './chunk';

const sample = `[[page 1]]
INTRODUCTION
Terraforming Mars is a game about corporations. Each player takes the role of a corporation.

[[page 2]]
ACTION PHASE
On your turn, you take one action or pass. Passing ends your participation in the generation.

Some cards have requirements. If the oxygen level is 8% or higher, you may play the card.

[[page 3]]
END OF GENERATION
Production happens at the end of each generation.`;

describe('chunkRulebookText', () => {
	it('is deterministic', () => {
		expect(chunkRulebookText(sample)).toEqual(chunkRulebookText(sample));
	});

	it('tracks page markers', () => {
		const chunks = chunkRulebookText(sample, { maxTokens: 60, overlapTokens: 0 });
		expect(chunks[0].pageFrom).toBe(1);
		expect(chunks.at(-1)?.pageTo).toBe(3);
	});

	it('records the section each chunk belongs to', () => {
		const chunks = chunkRulebookText(sample, { maxTokens: 60, overlapTokens: 0 });
		expect(chunks.some((c) => c.section === 'ACTION PHASE')).toBe(true);
	});

	it('keeps chunks within the token budget', () => {
		const long = Array.from({ length: 200 }, (_, i) => `Paragraph ${i}. ` + 'x '.repeat(200)).join('\n\n');
		for (const chunk of chunkRulebookText(long, { maxTokens: 100, overlapTokens: 0 })) {
			const tokens = Math.ceil(chunk.content.length / 4);
			expect(tokens).toBeLessThanOrEqual(130); // generous: sentences are not split mid-way
		}
	});

	it('carries overlap between consecutive chunks', () => {
		const long = Array.from({ length: 60 }, (_, i) => `Paragraph ${i} of many. `.repeat(4)).join('\n\n');
		const chunks = chunkRulebookText(long, { maxTokens: 300, overlapTokens: 40 });
		expect(chunks.length).toBeGreaterThan(1);
		const firstTail = chunks[0].content.split('\n\n').at(-1);
		expect(chunks[1].content).toContain(firstTail!);
	});

	it('splits very long single paragraphs by sentence', () => {
		const one = 'A'.repeat(3000) + '. ' + 'B'.repeat(3000) + '. ' + 'C'.repeat(3000) + '.';
		const chunks = chunkRulebookText(one, { maxTokens: 300, overlapTokens: 0 });
		expect(chunks.length).toBeGreaterThan(1);
		for (const c of chunks) expect(c.content.length).toBeLessThan(3000 * 3);
	});
});
