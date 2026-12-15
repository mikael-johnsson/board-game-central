import { DATABASE_URL } from '$app/env/private';
import { createDb, type AppDb } from './client';

let instance: { db: AppDb; close: () => Promise<void> } | null = null;

/**
 * Lazily created Drizzle client. Throws a readable error instead of a cryptic
 * driver failure when DATABASE_URL is missing (e.g. fresh clone without .env).
 *
 * NOTE: this connection uses the database owner role, so Postgres RLS does not
 * apply. Every query must scope by the authenticated user in code.
 */
export function getDb(): AppDb {
	if (!DATABASE_URL) {
		throw new Error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
	}
	if (!instance) {
		const created = createDb(DATABASE_URL);
		instance = { db: created.db, close: created.close };
	}
	return instance.db;
}
