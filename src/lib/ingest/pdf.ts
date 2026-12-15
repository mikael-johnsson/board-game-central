import { extractText, getDocumentProxy } from 'unpdf';

export type ExtractedPdf = {
	pageCount: number;
	/** Full text with `[[page N]]` markers so the chunker can attribute citations. */
	text: string;
};

export async function extractPdfText(bytes: Uint8Array): Promise<ExtractedPdf> {
	const pdf = await getDocumentProxy(bytes);
	const { totalPages, text } = await extractText(pdf, { mergePages: false });
	const pages = Array.isArray(text) ? text : [String(text)];

	const withMarkers = pages
		.map((page, index) => `[[page ${index + 1}]]\n${page.replace(/\s+\n/g, '\n').trim()}`)
		.join('\n\n');

	return { pageCount: totalPages, text: withMarkers };
}
