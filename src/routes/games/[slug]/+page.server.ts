import { error } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import type { PageServerLoad } from './$types';
import { getDb } from '#lib/server/db';
import { games, houseRules } from '#lib/server/db/schema';

export const load: PageServerLoad = async ({ params }) => {
	const db = getDb();

	const [game] = await db.select().from(games).where(eq(games.slug, params.slug)).limit(1);
	if (!game) {
		error(404, `No game with slug "${params.slug}" on the shelf.`);
	}

	const rules = await db
		.select()
		.from(houseRules)
		.where(eq(houseRules.gameId, game.id))
		.orderBy(asc(houseRules.createdAt));

	return { game, houseRules: rules };
};
