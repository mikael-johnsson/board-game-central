/**
 * Deterministic, dependency-free embeddings used until a provider key exists.
 *
 * It is a lexical bag-of-tokens projection: texts that share words end up with
 * similar vectors, so retrieval, ranking and the eval harness exercise real code
 * paths. It is NOT semantic — swap in a real provider for that.
 */
const DIMENSIONS = 1536;

function hash32(value: string): number {
	let h = 2166136261;
	for (let i = 0; i < value.length; i++) {
		h ^= value.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

export function embedMock(texts: string[]): number[][] {
	return texts.map((text) => {
		const vector = new Float64Array(DIMENSIONS);
		const tokens = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

		for (const token of tokens) {
			const h = hash32(token);
			vector[h % DIMENSIONS] += 1;
			vector[(h >>> 7) % DIMENSIONS] += 0.5;
		}

		let norm = 0;
		for (const value of vector) norm += value * value;
		norm = Math.sqrt(norm) || 1;

		return Array.from(vector, (value) => value / norm);
	});
}

export const MOCK_EMBEDDING_DIMENSIONS = DIMENSIONS;
