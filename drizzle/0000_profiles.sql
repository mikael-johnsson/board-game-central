-- Targeted migration for the profiles feature. This intentionally does not
-- touch any pre-existing tables: an unmerged feature branch owns another table
-- that `drizzle-kit push` cannot safely reconcile yet.
CREATE TABLE IF NOT EXISTS "profiles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "profiles_username_normalized_unique" ON "profiles" USING btree (lower("username"));
