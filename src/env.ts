import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * Single source of truth for environment variables (SvelteKit 3 typed env).
 * Public vars are importable from `$app/env/public`, everything else from
 * `$app/env/private` (server-only).
 *
 * Every var is optional so a fresh clone renders with setup notices instead of
 * crashing — the code paths that need them check for empty strings.
 */
export const variables = defineEnvVars({
	PUBLIC_SUPABASE_URL: {
		public: true,
		schema: (value) => value ?? '',
		description: 'Supabase project URL (https://<ref>.supabase.co)'
	},
	PUBLIC_SUPABASE_ANON_KEY: {
		public: true,
		schema: (value) => value ?? '',
		description: 'Supabase anon/publishable key'
	},
	SUPABASE_SERVICE_ROLE_KEY: {
		schema: (value) => value ?? '',
		description: 'Server-only key for admin tasks (group invites)'
	},
	DATABASE_URL: {
		schema: (value) => value ?? '',
		description: 'Postgres connection string (Supabase session pooler)'
	},
	AI_PROVIDER: {
		schema: (value) => value ?? '',
		description: 'Chat/embedding provider; empty means mock'
	},
	AI_API_KEY: { schema: (value) => value ?? '', description: 'Provider API key' },
	AI_CHAT_MODEL: { schema: (value) => value ?? '', description: 'Chat model id' },
	AI_EMBEDDING_MODEL: { schema: (value) => value ?? '', description: 'Embedding model id' }
});
