import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { DATABASE_URL } from '$app/env/private';
import * as schema from './schema';

let client: ReturnType<typeof postgres> | null = null;

/**
 * Lazily created Drizzle client. Throws a readable error instead of a cryptic
 * driver failure when DATABASE_URL is missing (e.g. fresh clone without .env).
 */
export function getDb() {
	const url = DATABASE_URL;
	if (!url) {
		throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
	}
	if (!client) {
		client = postgres(url, { prepare: false, max: 5 });
	}
	return drizzle(client, { schema });
}
