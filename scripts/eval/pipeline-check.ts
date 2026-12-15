/**
 * Pipeline smoke test: ingest a small SYNTHETIC rulebook (our own words, no
 * copyrighted text), run a vector query, then delete the document again.
 * Run: npm run eval:pipeline
 */
import { eq } from 'drizzle-orm';
import { createEmbedder } from '#lib/ai/embeddings';
import { ingestRulebook } from '#lib/ingest/ingest';
import { createDb } from '#lib/server/db/client';
import { retrieveChunks } from '#lib/server/retrieval';
import { rulebookDocuments } from '#lib/server/db/schema';

const SAMPLE = `[[page 1]]
ACTION PHASE
On your turn in this test game you perform exactly one action: play a card, take a standard project, or pass. Passing ends your participation for the generation.

[[page 2]]
END OF GENERATION
When all players have passed, the generation ends. Production is collected, then the first player marker moves clockwise and a new generation begins.`;

async function main() {
	const vals: Record<string, string> = {};
	for (const file of ['.env.local', '.env']) {
		try {
			for (const line of (await import('node:fs')).readFileSync(file, 'utf8').split('\n')) {
				const l = line.trim();
				if (l && !l.startsWith('#') && l.includes('=')) {
					const i = l.indexOf('=');
					if (!(l.slice(0, i).trim() in vals)) {
						vals[l.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^"|"$/g, '');
					}
				}
			}
		} catch { /* ignore missing */ }
	}
	const url = process.env.DATABASE_URL ?? vals.DATABASE_URL;
	if (!url) throw new Error('DATABASE_URL is not set');

	const { db, close } = createDb(url);
	const [game] = await db.query.games.findMany({ where: (g, { eq }) => eq(g.slug, 'terraforming-mars') });
	if (!game) throw new Error('games are not seeded');

	const embedder = createEmbedder({ provider: process.env.AI_PROVIDER ?? vals.AI_PROVIDER ?? '', apiKey: process.env.AI_API_KEY ?? vals.AI_API_KEY ?? '', model: process.env.AI_EMBEDDING_MODEL ?? vals.AI_EMBEDDING_MODEL ?? '' });
	const ownerId = crypto.randomUUID();

	const result = await ingestRulebook({
		db,
		embedder,
		gameId: game.id,
		ownerId,
		title: 'PIPELINE CHECK (synthetic, delete me)',
		text: SAMPLE
	});
	console.log(`ingested ${result.chunkCount} chunks via ${result.embedder}`);

	for (const question of ['what can I do on my turn?', 'when does the generation end?']) {
		const [vector] = await embedder.embed([question]);
		const chunks = await retrieveChunks(db, { gameId: game.id, queryVector: vector, ownerId });
		console.log(`\nQ: ${question}`);
		for (const c of chunks.slice(0, 2)) {
			console.log(`  p${c.pageFrom} ${c.section ?? ''} (sim ${(c.similarity * 100).toFixed(0)} %): ${c.content.slice(0, 70)}…`);
		}
	}

	await db.delete(rulebookDocuments).where(eq(rulebookDocuments.id, result.documentId));
	console.log('\ncleaned up test document');
	await close();
}

main();
