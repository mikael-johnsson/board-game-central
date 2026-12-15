/**
 * Deterministic rulebook chunker.
 *
 * Input conventions (produced by the PDF extractor or pasted text):
 * - Page markers: `[[page 12]]` on their own line (form feeds are treated the same).
 * - Headings: markdown `#` lines, or ALL-CAPS lines of 4+ letters.
 *
 * Chunks target ~800–1000 tokens (estimated at 4 chars/token) with 10–15 % overlap,
 * and carry the section heading and page range they came from so citations can point
 * at a physical place in the rulebook.
 */

export type RuleChunkDraft = {
	ordinal: number;
	content: string;
	section: string | null;
	pageFrom: number | null;
	pageTo: number | null;
};

export type ChunkOptions = {
	/** Target chunk size in tokens (estimated). */
	maxTokens?: number;
	/** Overlap carried between consecutive chunks, in tokens. */
	overlapTokens?: number;
};

const CHARS_PER_TOKEN = 4;
const DEFAULT_MAX_TOKENS = 900;
const DEFAULT_OVERLAP_TOKENS = 120; // ~13 %

type Page = { page: number | null; text: string };
type Piece = { text: string; section: string | null; page: number | null };

function splitPages(raw: string): Page[] {
	const parts: Page[] = [];
	let buffer: string[] = [];
	let page: number | null = null;

	const flush = () => {
		const text = buffer.join('\n').trim();
		if (text) parts.push({ page, text });
		buffer = [];
	};

	for (const rawLine of raw.split(/\r?\n/)) {
		const marker = rawLine.match(/^\s*\[\[\s*page\s+(\d+)\s*\]\]\s*$/i);
		const bareFormFeed = rawLine.replace(/\f/g, '').trim();

		if (marker) {
			flush();
			page = Number(marker[1]);
			continue;
		}
		if (rawLine.includes('\f') && bareFormFeed === '') {
			flush();
			page = page === null ? null : page + 1;
			continue;
		}

		for (const [index, segment] of rawLine.split('\f').entries()) {
			if (index > 0) {
				flush();
				page = page === null ? null : page + 1;
			}
			buffer.push(segment);
		}
	}
	flush();

	return parts.length > 0 ? parts : [{ page: null, text: raw.trim() }];
}

function isHeading(line: string): boolean {
	const trimmed = line.trim();
	if (trimmed.startsWith('#')) return true;
	// A heading is short, uppercase, and does not end like a sentence.
	if (trimmed.length > 80 || /[.!?:]$/.test(trimmed)) return false;
	const letters = trimmed.replace(/[^A-Za-zÅÄÖåäö]/g, '');
	return letters.length >= 4 && letters === letters.toUpperCase();
}

function splitIntoPieces(pages: Page[]): Piece[] {
	const pieces: Piece[] = [];
	let section: string | null = null;
	for (const page of pages) {
		for (const para of page.text.split(/\n\s*\n/)) {
			const lines = para.split('\n');
			if (lines.every((l) => isHeading(l.trim()))) {
				section = lines.map((l) => l.replace(/^#+\s*/, '').trim()).join(' — ');
				continue;
			}
			if (lines[0] && isHeading(lines[0].trim()) && lines.length > 1) {
				section = lines[0].replace(/^#+\s*/, '').trim();
				pieces.push({ text: lines.slice(1).join('\n').trim(), section, page: page.page });
				continue;
			}
			if (para.trim()) {
				pieces.push({ text: para.trim(), section, page: page.page });
			}
		}
	}
	return pieces;
}

function sentenceSplit(text: string): string[] {
	return text
		.split(/(?<=[.!?])\s+(?=[A-ZÅÄÖ])/g)
		.map((s) => s.trim())
		.filter(Boolean);
}

export function chunkRulebookText(raw: string, options: ChunkOptions = {}): RuleChunkDraft[] {
	const maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS;
	const overlapTokens = options.overlapTokens ?? DEFAULT_OVERLAP_TOKENS;
	const pieces = splitIntoPieces(splitPages(raw));

	const chunks: RuleChunkDraft[] = [];
	let buffer: Piece[] = [];
	let bufferTokens = 0;
	let section: string | null = null;
	let page: number | null = null;

	const pieceTokens = (p: Piece) => Math.ceil(p.text.length / CHARS_PER_TOKEN);

	const flush = () => {
		if (buffer.length === 0) return;
		chunks.push({
			ordinal: chunks.length,
			content: buffer.map((p) => p.text).join('\n\n'),
			section: buffer[0]?.section ?? section,
			pageFrom: buffer.find((p) => p.page !== null)?.page ?? page,
			pageTo: [...buffer].reverse().find((p) => p.page !== null)?.page ?? page
		});
		// Keep trailing pieces worth ~overlapTokens for the next chunk.
		const kept: Piece[] = [];
		let keptTokens = 0;
		for (const piece of [...buffer].reverse()) {
			const t = pieceTokens(piece);
			if (keptTokens + t > overlapTokens && kept.length > 0) break;
			kept.unshift(piece);
			keptTokens += t;
		}
		buffer = kept;
		bufferTokens = keptTokens;
	};

	for (const piece of pieces) {
		if (piece.section !== null && piece.section !== section) section = piece.section;
		if (piece.page !== null && piece.page !== page) page = piece.page;

		const tokens = pieceTokens(piece);
		if (bufferTokens + tokens > maxTokens && bufferTokens > 0) {
			flush();
		}

		if (tokens > maxTokens) {
			// Very long piece: split by sentences into standalone chunks.
			let sentenceBuffer: string[] = [];
			let sentenceTokens = 0;
			for (const sentence of sentenceSplit(piece.text)) {
				const t = Math.ceil(sentence.length / CHARS_PER_TOKEN);
				if (sentenceTokens + t > maxTokens && sentenceBuffer.length > 0) {
					chunks.push({
						ordinal: chunks.length,
						content: sentenceBuffer.join(' '),
						section,
						pageFrom: piece.page,
						pageTo: piece.page
					});
					sentenceBuffer = [];
					sentenceTokens = 0;
				}
				sentenceBuffer.push(sentence);
				sentenceTokens += t;
			}
			if (sentenceBuffer.length > 0) {
				chunks.push({
					ordinal: chunks.length,
					content: sentenceBuffer.join(' '),
					section,
					pageFrom: piece.page,
					pageTo: piece.page
				});
			}
			buffer = [];
			bufferTokens = 0;
			continue;
		}

		buffer.push(piece);
		bufferTokens += tokens;
	}
	flush();

	return chunks;
}
