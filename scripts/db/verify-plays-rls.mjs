// Non-destructive play RLS verification. Run with:
//   node --env-file=.env.local scripts/db/verify-plays-rls.mjs
// Fixtures live in a transaction that always rolls back. The direct connection bypasses
// RLS, so checks switch to the authenticated role locally.
import postgres from 'postgres';

const url = process.env.DATABASE_URL ?? process.env.BGC_TEST_DATABASE_URL;
if (!url) throw new Error('DATABASE_URL or BGC_TEST_DATABASE_URL is required.');
const sql = postgres(url, { prepare: false, max: 1 });

try {
	const result = await sql.begin(async (tx) => {
		await tx`set local role authenticated`;
		const api = (await tx`select
			has_table_privilege('authenticated', 'public.plays', 'SELECT,INSERT') as plays_api,
			has_table_privilege('authenticated', 'public.play_results', 'SELECT,INSERT') as results_api,
			has_table_privilege('anon', 'public.plays', 'SELECT') as anon_plays,
			(select relrowsecurity from pg_class where oid = 'public.plays'::regclass) as plays_rls,
			(select relrowsecurity from pg_class where oid = 'public.play_results'::regclass) as results_rls`)[0];
		if (!api.plays_api || !api.results_api || !api.plays_rls || !api.results_rls) return { api, skipped: 'play grants or RLS are not applied yet' };
		await tx`reset role`;

		const owner = '99000000-0000-4000-8000-000000000001';
		const member = '99000000-0000-4000-8000-000000000002';
		const outsider = '99000000-0000-4000-8000-000000000003';
		await tx`insert into auth.users (id, email) values (${owner}, 'rls-play-owner@example.test'), (${member}, 'rls-play-member@example.test'), (${outsider}, 'rls-play-outsider@example.test')`;
		const group = '99000000-0000-4000-8000-000000000010';
		const play = '99000000-0000-4000-8000-000000000020';
		const game = (await tx`select id from games limit 1`)[0]?.id;
		if (!game) throw new Error('Seed a game first.');
		await tx`insert into groups (id, name, owner_id, invite_code) values (${group}, 'RLS play smoke', ${owner}, 'RLSPLAY1')`;
		await tx`insert into group_members (group_id, user_id, role, status) values (${group}, ${owner}, 'owner', 'active'), (${group}, ${member}, 'member', 'active')`;
		await tx`insert into plays (id, group_id, game_id, logged_by) values (${play}, ${group}, ${game}, ${owner})`;
		await tx`insert into play_results (play_id, user_id, placement, is_win) values (${play}, ${owner}, 1, true)`;

		async function as(user) {
			await tx`set local role authenticated`;
			await tx`select set_config('request.jwt.claim.sub', ${user}, true)`;
		}
		await as(owner);
		const ownerSees = await tx`select count(*)::int as count from play_results where play_id = ${play}`;
		await as(member);
		const memberSees = await tx`select count(*)::int as count from play_results where play_id = ${play}`;
		await as(outsider);
		const outsiderSees = await tx`select count(*)::int as count from plays where group_id = ${group}`;
		let blockedInsert = false;
		try { await tx`insert into play_results (play_id, user_id, placement) values (${play}, ${owner}, 2)`; } catch { blockedInsert = true; }
		return { api, ownerSees: ownerSees[0].count, memberSees: memberSees[0].count, outsiderSees: outsiderSees[0].count, blockedInsert };
	});
	console.log(result);
	if (result.skipped) process.exitCode = 1;
	else if (result.ownerSees !== 1 || result.memberSees !== 1 || result.outsiderSees !== 0 || !result.blockedInsert) process.exitCode = 1;
} finally {
	await sql.end({ timeout: 2 });
}
