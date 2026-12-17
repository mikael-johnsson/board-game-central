import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import { createDb, type AppDb } from './db/client';
import { groupMembers, groups, profiles } from './db/schema';
import { createGroup } from './groups';

const url = process.env.BGC_TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;
suite('profile RLS', () => {
	let db: AppDb;
	let close: () => Promise<void>;
	const owner = '57000000-0000-4000-8000-000000000001';
	const member = '57000000-0000-4000-8000-000000000002';
	const outsider = '57000000-0000-4000-8000-000000000003';
	let groupId: string;
	let canTestRls = false;

	beforeAll(async () => {
		if (!url) return;
		({ db, close } = createDb(url));
		await db.execute(sql`delete from profiles where user_id in (${owner}, ${member}, ${outsider})`);
		await db.execute(sql`delete from groups where name = 'Profile RLS test'`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${member}, ${outsider})`);
		await db.execute(sql`insert into auth.users (id, email) values (${owner}, 'profile-rls-owner@example.test'), (${member}, 'profile-rls-member@example.test'), (${outsider}, 'profile-rls-outsider@example.test')`);
		groupId = (await createGroup(db, owner, 'Profile RLS test')).id;
		await db.insert(groupMembers).values([{ groupId, userId: owner, role: 'owner', status: 'active' }, { groupId, userId: member, status: 'active' }]);
		await db.insert(profiles).values([{ userId: owner, username: 'TableHost' }, { userId: member, username: 'LuckyDice' }]);
		canTestRls = Boolean((await db.execute<{ rls: boolean }>(sql`select relrowsecurity from pg_class where oid = 'public.profiles'::regclass`))[0]?.rls);
	});
	afterAll(async () => {
		if (!url) return;
		await db.execute(sql`delete from groups where name = 'Profile RLS test'`);
		await db.execute(sql`delete from profiles where user_id in (${owner}, ${member}, ${outsider})`);
		await db.execute(sql`delete from auth.users where id in (${owner}, ${member}, ${outsider})`);
		await close();
	});

	async function as<T>(userId: string, fn: (tx: Parameters<Parameters<AppDb['transaction']>[0]>[0]) => Promise<T>): Promise<T> {
		return db.transaction(async (tx) => {
			await tx.execute(sql`set local role authenticated`);
			await tx.execute(sql`select set_config('request.jwt.claim.sub', ${userId}, true)`);
			return fn(tx);
		});
	}

	it('lets active members read co-member profiles but not arbitrary profiles', async (ctx) => {
		if (!canTestRls) ctx.skip();
		expect((await as(owner, (tx) => tx.select({ username: profiles.username }).from(profiles).where(eq(profiles.userId, member))))).toHaveLength(1);
		expect(await as(member, (tx) => tx.select({ username: profiles.username }).from(profiles).where(eq(profiles.userId, outsider)))).toEqual([]);
		expect(await as(outsider, (tx) => tx.select({ username: profiles.username }).from(profiles))).toEqual([]);
	});

	it('lets a user update only their own profile and blocks cross-user updates', async (ctx) => {
		if (!canTestRls) ctx.skip();
		expect(await as(owner, (tx) => tx.update(profiles).set({ username: 'UpdatedHost' }).where(eq(profiles.userId, owner)).returning({ username: profiles.username }))).toEqual([{ username: 'UpdatedHost' }]);
		expect(await as(member, (tx) => tx.update(profiles).set({ username: 'Hijacked' }).where(eq(profiles.userId, owner)).returning({ username: profiles.username }))).toEqual([]);
	});
});
