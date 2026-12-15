import { pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Day 1 placeholder table so `db:generate` / `db:push` has something to chew on.
 * The real domain schema (games, rulebook_documents, rule_chunks, house_rules,
 * groups, plays, play_results, chat_*) lands in the day 2 slices.
 */
export const appMeta = pgTable('app_meta', {
	id: uuid('id').primaryKey().defaultRandom(),
	key: text('key').notNull().unique(),
	value: text('value').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});
