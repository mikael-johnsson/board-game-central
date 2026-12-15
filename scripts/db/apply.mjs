import fs from 'node:fs';
import postgres from 'postgres';

const file = process.argv[2];
if (!file) {
	console.error('usage: node scripts/db/apply.mjs <file.sql>');
	process.exit(1);
}

const vals = {};
for (const envFile of ['.env.local', '.env']) {
	if (!fs.existsSync(envFile)) continue;
	for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
		const l = line.trim();
		if (l && !l.startsWith('#') && l.includes('=')) {
			const i = l.indexOf('=');
			const key = l.slice(0, i).trim();
			if (!(key in vals)) vals[key] = l.slice(i + 1).trim().replace(/^"|"$/g, '');
		}
	}
}

const url = process.env.DATABASE_URL || vals.DATABASE_URL;
if (!url) {
	console.error('DATABASE_URL is not set (.env.local or .env)');
	process.exit(1);
}

const sql = postgres(url, { prepare: false, max: 1 });
await sql.file(file);
console.log(`applied ${file}`);
await sql.end();
