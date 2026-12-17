// Non-destructive profile RLS verification. Run with:
//   node --env-file=.env.local scripts/db/verify-profiles-rls.mjs
// Fixtures live in a transaction that always rolls back.
import postgres from 'postgres';

const url = process.env.DATABASE_URL ?? process.env.BGC_TEST_DATABASE_URL;
if (!url) throw new Error('DATABASE_URL or BGC_TEST_DATABASE_URL is required.');
const sql = postgres(url, { prepare: false, max: 1 });

try {
	const result = await sql.begin(async (tx) => {
		const api = (await tx`select
			has_table_privilege('authenticated', 'public.profiles', 'SELECT,INSERT,UPDATE') as profiles_api,
			(select relrowsecurity from pg_class where oid = 'public.profiles'::regclass) as profiles_rls`)[0];
		if (!api.profiles_api || !api.profiles_rls) return { api, skipped: 'profile grants or RLS are not applied yet' };

		const owner = '98000000-0000-4000-8000-000000000001';
		const member = '98000000-0000-4000-8000-000000000002';
		const outsider = '98000000-0000-4000-8000-000000000003';
		const group = '98000000-0000-4000-8000-000000000010';
		await tx`insert into auth.users (id, email) values
			(${owner}, 'rls-profile-owner@example.test'),
			(${member}, 'rls-profile-member@example.test'),
			(${outsider}, 'rls-profile-outsider@example.test')`;
		await tx`insert into groups (id, name, owner_id, invite_code) values (${group}, 'RLS profile smoke', ${owner}, 'RLSPROF1')`;
		await tx`insert into group_members (group_id, user_id, role, status) values
			(${group}, ${owner}, 'owner', 'active'), (${group}, ${member}, 'member', 'active')`;
		await tx`insert into profiles (user_id, username) values (${owner}, 'TableHost'), (${member}, 'LuckyDice')`;

		async function as(user) {
			await tx`set local role authenticated`;
			await tx`select set_config('request.jwt.claim.sub', ${user}, true)`;
		}
		await as(owner);
		const ownerSees = await tx`select count(*)::int as count from profiles`;
		await as(member);
		const memberSees = await tx`select count(*)::int as count from profiles`;
		await as(outsider);
		const outsiderSees = await tx`select count(*)::int as count from profiles`;
		const blockedUpdate = await tx`update profiles set username = 'Hijacked' where user_id = ${owner} returning user_id`;

		await as(owner);
		const ownerCanUpdate = await tx`update profiles set username = 'UpdatedHost' where user_id = ${owner} returning username`;
		return { api, ownerSees: ownerSees[0].count, memberSees: memberSees[0].count, outsiderSees: outsiderSees[0].count, blockedUpdate: blockedUpdate.length, ownerCanUpdate: ownerCanUpdate[0]?.username };
	});
	console.log(result);
	if (result.skipped) process.exitCode = 1;
	else if (result.ownerSees !== 2 || result.memberSees !== 2 || result.outsiderSees !== 0 || result.blockedUpdate !== 0 || result.ownerCanUpdate !== 'UpdatedHost') process.exitCode = 1;
} finally {
	await sql.end({ timeout: 2 });
}
