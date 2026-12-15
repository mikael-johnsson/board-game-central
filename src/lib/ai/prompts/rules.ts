/**
 * RAG prompt for rule questions. Kept as pure functions so the prompt is
 * unit-testable and never built inline in a route (repo convention).
 */

export type CitationKind = 'official' | 'house';

export type PromptSource = {
	id: string;
	documentId: string;
	section: string | null;
	pageFrom: number | null;
	pageTo: number | null;
	content: string;
	kind: CitationKind;
};

export type Citation = {
	gameId: string;
	documentId: string;
	section: string | null;
	page: string | null;
	kind: CitationKind;
	/** Short display excerpt; the full text stays in the prompt only. */
	quote: string;
};

/** Fixed honest fallback when retrieval has nothing to offer the model. */
export const NO_SOURCE_ANSWER = "That isn't in the rulebook I have.";

export function formatPage(pageFrom: number | null, pageTo: number | null): string | null {
	if (pageFrom == null && pageTo == null) return null;
	if (pageFrom != null && pageTo != null && pageFrom !== pageTo) return `${pageFrom}–${pageTo}`;
	return String(pageFrom ?? pageTo);
}

export function citationExcerpt(content: string, maxChars = 220): string {
	const normalized = content.replace(/\s+/g, ' ').trim();
	if (normalized.length <= maxChars) return normalized;
	const cut = normalized.slice(0, maxChars);
	const lastSpace = cut.lastIndexOf(' ');
	return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function toCitation(source: PromptSource, gameId: string): Citation {
	return {
		gameId,
		documentId: source.documentId,
		section: source.section,
		page: formatPage(source.pageFrom, source.pageTo),
		kind: source.kind,
		quote: citationExcerpt(source.content)
	};
}

function sourceLabel(source: PromptSource): string {
	const parts = [
		source.section ?? 'Rulebook',
		formatPage(source.pageFrom, source.pageTo) ? `p. ${formatPage(source.pageFrom, source.pageTo)}` : null,
		source.kind === 'house' ? 'House rule' : 'Official'
	].filter((part): part is string => part !== null);
	return parts.join(' · ');
}

/**
 * System prompt: answer only from sources, cite with [id] tags, degrade
 * honestly. Voice per PRODUCT.md — plain, dry, no exclamation marks.
 */
export function buildRuleSystemPrompt(game: { name: string; editionNote?: string | null }): string {
	const edition = game.editionNote ? ` Edition in use: ${game.editionNote}.` : '';
	return [
		`You answer rule questions about the board game ${game.name}.${edition}`,
		'Use only the numbered sources provided in the user message. Never use outside knowledge about the game.',
		'Explain in your own words. Read the sources, understand them, and teach the rule clearly — do not retell or paste the source text.',
		'When the question asks how something works or how to win, give a complete but compact step-by-step explanation grounded in the sources.',
		'Quote the rulebook only when exact wording matters, and keep each quote to a short phrase — never a whole passage.',
		'Cite the sources you used inline with their number in square brackets, like [1] or [2]. Every substantive claim carries a citation.',
		'Plain sentences, no exclamation marks.',
		'House rules are labelled as house rules in the sources. Never present a house rule as official rules text.',
		`If the sources do not answer the question, reply with exactly: ${NO_SOURCE_ANSWER}`
	].join('\n');
}

/**
 * Citations the answer actually used, in answer order. Falls back to all
 * provided citations if the model failed to tag any (keeps claims verifiable).
 */
export function citedCitations(answer: string, citations: Citation[]): Citation[] {
	const seen = new Set<number>();
	for (const match of answer.matchAll(/\[(\d+)\]/g)) {
		const index = Number(match[1]) - 1;
		if (index >= 0 && index < citations.length) seen.add(index);
	}
	if (seen.size === 0) return citations;
	return [...seen].map((index) => citations[index]);
}

/**
 * User message: the question plus numbered, tagged sources. Each source block
 * carries its citation label so the model can attribute answers correctly.
 */
export function buildQuestionPrompt(question: string, sources: PromptSource[]): string {
	const blocks = sources.map(
		(source, index) =>
			`[${index + 1}] ${sourceLabel(source)}\n${source.content.trim()}`
	);
	return [`Question: ${question.trim()}`, '', 'Sources:', ...blocks].join('\n\n');
}
