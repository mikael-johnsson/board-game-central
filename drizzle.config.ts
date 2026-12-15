import dotenv from 'dotenv';

// Local env may live in .env.local (Vercel-style) or .env — load both.
dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env' });
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
	dialect: 'postgresql',
	schema: './src/lib/server/db/schema.ts',
	out: './drizzle',
	dbCredentials: {
		url: process.env.DATABASE_URL ?? ''
	},
	strict: true,
	verbose: true
});
