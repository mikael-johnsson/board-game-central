import { asc } from 'drizzle-orm';
import type { PageServerLoad } from './$types';
import { getDb } from '#lib/server/db';
import { games } from '#lib/server/db/schema';

export const load: PageServerLoad = async () => {
	try {
		const db = getDb();
		const list = await db.select().from(games).orderBy(asc(games.name));
		return { games: list, dbError: null };
	} catch (error) {
		return { games: [], dbError: (error as Error).message };
	}
};
