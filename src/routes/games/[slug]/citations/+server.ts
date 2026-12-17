import { json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { RequestHandler } from './$types';
import { getDb } from '#lib/server/db';
import { games } from '#lib/server/db/schema';
import { citationSourceRequest, getCitationSource } from '#lib/server/citations';

export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!locals.user) return json({ error: 'Sign in to read the full source.' }, { status: 401 });
	const parsed = citationSourceRequest.safeParse(await request.json().catch(() => null));
	if (!parsed.success) return json({ error: 'That source could not be found.' }, { status: 400 });

	const db = getDb();
	const [game] = await db.select({ id: games.id }).from(games).where(eq(games.slug, params.slug)).limit(1);
	if (!game) return json({ error: 'That source is not available to you.' }, { status: 404 });
	const source = await getCitationSource(db, locals.user.id, game.id, {
		kind: parsed.data.kind,
		sourceId: parsed.data.sourceId
	});
	if (!source) return json({ error: 'That source is not available to you.' }, { status: 404 });
	return json(source);
};
