/**
 * Retrieval eval: embeds each question, runs the same vector search as the chat,
 * and reports how often an expected chunk lands in the top k.
 *
 * With the mock embedder this measures lexical overlap only — numbers become
 * meaningful when a real provider is configured.
 */
import fs from 'node:fs';
import path from 'node:path';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { createEmbedder } from '#lib/ai/embeddings';
import { createDb } from '#lib/server/db/client';
import { ruleChunks } from '#lib/server/db/schema';

type EvalCase = {
	id: string;
	game: string;
	question: string;
	expect: { section?: string; keywords?: string[] };
};

function loadEnv() {
	const vals: Record<string, string> = {};
	for (const file of ['.env.local', '.env']) {
		if (!fs.existsSync(file)) continue;
		for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
			const l = line.trim();
			if (l && !l.startsWith('#') && l.includes('=')) {
				const i = l.indexOf('=');
				if (!(l.slice(0, i).trim() in vals)) {
					vals[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^"|"$/g, '');
				}
			}
		}
	}
	return vals;
}

async function main() {
	const strict = process.argv.includes('--strict');
	const kArg = process.argv.indexOf('--k');
	const topK = kArg === -1 ? 5 : Number(process.argv[kArg + 1]);
	if (!Number.isInteger(topK) || topK < 1) {
		console.error('--k expects a positive integer, e.g. --k 5');
		process.exit(1);
	}

	const env = loadEnv();
	const url = process.env.DATABASE_URL ?? env.DATABASE_URL;
	if (!url) {
		console.error('DATABASE_URL is not set.');
		process.exit(1);
	}

	const cases = fs
		.readFileSync(path.resolve('evals/rules.jsonl'), 'utf8')
		.split('\n')
		.filter((l) => l.trim())
		.map((l) => JSON.parse(l) as EvalCase);

	const embedder = createEmbedder({
		provider: process.env.AI_PROVIDER ?? env.AI_PROVIDER ?? '',
		apiKey: process.env.AI_API_KEY ?? env.AI_API_KEY ?? '',
		model: process.env.AI_EMBEDDING_MODEL ?? env.AI_EMBEDDING_MODEL ?? ''
	});

	const { db, close } = createDb(url);
	const games = await db.query.games.findMany();
	const gameBySlug = new Map(games.map((g) => [g.slug, g]));

	let hits = 0;
	const results: string[] = [];

	for (const testCase of cases) {
		const game = gameBySlug.get(testCase.game);
		if (!game) {
			results.push(`SKIP ${testCase.id} — game ${testCase.game} is not seeded`);
			continue;
		}

		const [queryVector] = await embedder.embed([testCase.question]);
		const vectorLiteral = `[${queryVector.join(',')}]`;

		const distance = sql<number>`${ruleChunks.embedding} <=> ${vectorLiteral}::vector`;
		const retrieved = await db
			.select({ content: ruleChunks.content, section: ruleChunks.section })
			.from(ruleChunks)
			.where(and(eq(ruleChunks.gameId, game.id), isNotNull(ruleChunks.embedding)))
			.orderBy(distance)
			.limit(topK);
		const match = retrieved.some((row) => {
			const haystack = `${row.section ?? ''}\n${row.content}`.toLowerCase();
			const keywordHit = testCase.expect.keywords?.some((kw) => haystack.includes(kw.toLowerCase()));
			const sectionHit = testCase.expect.section
				? (row.section ?? '').toLowerCase().includes(testCase.expect.section.toLowerCase())
				: false;
			return keywordHit || sectionHit;
		});

		if (match) hits += 1;
		results.push(
			`${match ? 'PASS' : 'FAIL'} ${testCase.id.padEnd(8)} top:${retrieved.length} ${
				retrieved[0]?.section ?? '—'
			}`
		);
	}

	console.log(`\nEmbedder: ${embedder.name} · top ${topK}`);
	console.log(results.join('\n'));
	const rate = (hits / cases.length) * 100;
	console.log(`\nHit rate: ${hits}/${cases.length} (${rate.toFixed(0)} %)`);

	await close();
	if (strict && rate < 80) process.exit(1);
}

main();
