import { sql } from 'drizzle-orm';
import {
	boolean,
	customType,
	index,
	integer,
	jsonb,
	pgTable,
	primaryKey,
	text,
	timestamp,
	unique,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';

/** pgvector column. Dimensions match OpenAI `text-embedding-3-small`. */
const vector1536 = customType<{ data: number[]; driverData: string }>({
	dataType() {
		return 'vector(1536)';
	},
	toDriver(value) {
		return `[${value.join(',')}]`;
	},
	fromDriver(value) {
		return value.slice(1, -1).split(',').map(Number);
	}
});

const tsvector = customType<{ data: string }>({
	dataType() {
		return 'tsvector';
	}
});

// ---------------------------------------------------------------------------
// Games & rulebooks
// ---------------------------------------------------------------------------

export const games = pgTable('games', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: text('name').notNull(),
	slug: text('slug').notNull().unique(),
	year: integer('year'),
	minPlayers: integer('min_players'),
	maxPlayers: integer('max_players'),
	playtimeMinutes: integer('playtime_minutes'),
	publisher: text('publisher'),
	bggId: text('bgg_id'),
	coverUrl: text('cover_url'),
	/** Which printing/edition the rules refer to — citations are only unambiguous with it. */
	editionNote: text('edition_note'),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const rulebookDocuments = pgTable(
	'rulebook_documents',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		gameId: uuid('game_id')
			.notNull()
			.references(() => games.id, { onDelete: 'cascade' }),
		/** Owner of a private document. Public documents (none in the MVP) have no owner. */
		ownerId: uuid('owner_id'),
		/** Private documents stay private: full rulebook text is never published. */
		visibility: text('visibility', { enum: ['private', 'public'] })
			.notNull()
			.default('private'),
		title: text('title').notNull(),
		sourceUrl: text('source_url'),
		storagePath: text('storage_path'),
		pageCount: integer('page_count'),
		/** processing | ready | failed */
		status: text('status', { enum: ['processing', 'ready', 'failed'] })
			.notNull()
			.default('processing'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('rulebook_documents_game_idx').on(t.gameId)]
);

export const ruleChunks = pgTable(
	'rule_chunks',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		documentId: uuid('document_id')
			.notNull()
			.references(() => rulebookDocuments.id, { onDelete: 'cascade' }),
		gameId: uuid('game_id')
			.notNull()
			.references(() => games.id, { onDelete: 'cascade' }),
		ordinal: integer('ordinal').notNull(),
		section: text('section'),
		pageFrom: integer('page_from'),
		pageTo: integer('page_to'),
		content: text('content').notNull(),
		embedding: vector1536('embedding'),
		/** Full-text fallback search alongside vector similarity. Generated from content. */
		tsv: tsvector('tsv').generatedAlwaysAs(sql`to_tsvector('english', content)`),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		unique('rule_chunks_document_ordinal_unique').on(t.documentId, t.ordinal),
		index('rule_chunks_embedding_idx').using('hnsw', t.embedding.op('vector_cosine_ops')),
		index('rule_chunks_tsv_idx').using('gin', t.tsv),
		index('rule_chunks_game_idx').on(t.gameId)
	]
);

// ---------------------------------------------------------------------------
// House rules
// ---------------------------------------------------------------------------

export const houseRules = pgTable(
	'house_rules',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		gameId: uuid('game_id')
			.notNull()
			.references(() => games.id, { onDelete: 'cascade' }),
		authorId: uuid('author_id').notNull(),
		title: text('title').notNull(),
		/** Original text written by the user — never copied rulebook text. */
		body: text('body').notNull(),
		tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
		votes: integer('votes').notNull().default(0),
		visibility: text('visibility', { enum: ['private', 'public'] })
			.notNull()
			.default('public'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('house_rules_game_idx').on(t.gameId)]
);

// ---------------------------------------------------------------------------
// Profiles
// ---------------------------------------------------------------------------

export const profiles = pgTable(
	'profiles',
	{
		userId: uuid('user_id').primaryKey(),
		/** Display name; normalization is enforced by the application and unique index. */
		username: text('username').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [uniqueIndex('profiles_username_normalized_unique').on(sql`lower(${t.username})`)]
);

// ---------------------------------------------------------------------------
// Groups & plays
// ---------------------------------------------------------------------------

export const groups = pgTable('groups', {
	id: uuid('id').primaryKey().defaultRandom(),
	name: text('name').notNull(),
	ownerId: uuid('owner_id').notNull(),
	inviteCode: text('invite_code').notNull().unique(),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

export const groupMembers = pgTable(
	'group_members',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		groupId: uuid('group_id')
			.notNull()
			.references(() => groups.id, { onDelete: 'cascade' }),
		userId: uuid('user_id').notNull(),
		/** owner | member */
		role: text('role', { enum: ['owner', 'member'] })
			.notNull()
			.default('member'),
		/** pending | active */
		status: text('status', { enum: ['pending', 'active'] })
			.notNull()
			.default('active'),
		joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [unique('group_members_group_user_unique').on(t.groupId, t.userId)]
);

export const groupInvites = pgTable(
	'group_invites',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		groupId: uuid('group_id')
			.notNull()
			.references(() => groups.id, { onDelete: 'cascade' }),
		email: text('email').notNull(),
		invitedBy: uuid('invited_by').notNull(),
		/** pending | accepted | revoked */
		status: text('status', { enum: ['pending', 'accepted', 'revoked'] })
			.notNull()
			.default('pending'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [unique('group_invites_group_email_unique').on(t.groupId, t.email)]
);

export const plays = pgTable(
	'plays',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		groupId: uuid('group_id')
			.notNull()
			.references(() => groups.id, { onDelete: 'cascade' }),
		gameId: uuid('game_id')
			.notNull()
			.references(() => games.id, { onDelete: 'cascade' }),
		playedAt: timestamp('played_at', { withTimezone: true }).notNull().defaultNow(),
		notes: text('notes'),
		loggedBy: uuid('logged_by').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('plays_group_idx').on(t.groupId), index('plays_game_idx').on(t.gameId)]
);

export const playResults = pgTable(
	'play_results',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		playId: uuid('play_id')
			.notNull()
			.references(() => plays.id, { onDelete: 'cascade' }),
		userId: uuid('user_id').notNull(),
		/** 1 = winner. Ties are modelled as the same placement number. */
		placement: integer('placement').notNull(),
		score: integer('score'),
		isWin: boolean('is_win').notNull().default(false)
	},
	(t) => [
		unique('play_results_play_user_unique').on(t.playId, t.userId),
		index('play_results_play_idx').on(t.playId)
	]
);

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

export const chatThreads = pgTable(
	'chat_threads',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		userId: uuid('user_id').notNull(),
		gameId: uuid('game_id')
			.notNull()
			.references(() => games.id, { onDelete: 'cascade' }),
		title: text('title'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('chat_threads_user_game_idx').on(t.userId, t.gameId)]
);

export const chatMessages = pgTable(
	'chat_messages',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		threadId: uuid('thread_id')
			.notNull()
			.references(() => chatThreads.id, { onDelete: 'cascade' }),
		/** user | assistant */
		role: text('role', { enum: ['user', 'assistant'] }).notNull(),
		content: text('content').notNull(),
		/** Structured citations: [{ gameId, documentId, section, page, kind }] */
		citations: jsonb('citations').notNull().default(sql`'[]'::jsonb`),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [index('chat_messages_thread_idx').on(t.threadId)]
);

/** Day 1 placeholder table, kept for the connection smoke test. */
export const appMeta = pgTable('app_meta', {
	id: uuid('id').primaryKey().defaultRandom(),
	key: text('key').notNull().unique(),
	value: text('value').notNull(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
});

export type Game = typeof games.$inferSelect;
export type NewGame = typeof games.$inferInsert;
export type RuleChunk = typeof ruleChunks.$inferSelect;
export type HouseRule = typeof houseRules.$inferSelect;
export type Group = typeof groups.$inferSelect;
export type Profile = typeof profiles.$inferSelect;
export type Play = typeof plays.$inferSelect;
export type PlayResult = typeof playResults.$inferSelect;
export type ChatMessage = typeof chatMessages.$inferSelect;
