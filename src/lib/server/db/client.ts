import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

/**
 * Plain factory so scripts (eval, seeds) can create a client without SvelteKit's
 * `$app/env` virtual modules. The SvelteKit path lives in `./index.ts`.
 */
export function createDb(databaseUrl: string) {
	const client = postgres(databaseUrl, { prepare: false, max: 5 });
	const db = drizzle(client, { schema });
	return { db, client, close: () => client.end({ timeout: 5 }) };
}

export type AppDb = ReturnType<typeof createDb>['db'];
