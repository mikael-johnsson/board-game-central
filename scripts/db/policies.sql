-- Row level security for Board Game Central.
-- Idempotent: safe to run repeatedly (`npm run db:policies`).
-- Service role bypasses RLS entirely; these policies govern the anon/authenticated roles.

-- Tables created through the dashboard/service role do not inherit the API grants
-- that Supabase gives tables created through the API. Grant only the privileges the
-- policies below are written for; anon gets no group or play access.
grant select on public.games, public.house_rules, public.rulebook_documents, public.rule_chunks to authenticated;
grant select, insert, update, delete on public.house_rules, public.rulebook_documents, public.rule_chunks to authenticated;
grant select, insert, update, delete on public.groups, public.group_members, public.group_invites to authenticated;
grant select, insert, delete on public.plays, public.play_results to authenticated;
grant select, insert, delete on public.chat_threads, public.chat_messages to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;

-- games ---------------------------------------------------------------------
alter table games enable row level security;
drop policy if exists "games readable by everyone" on games;
create policy "games readable by everyone" on games for select using (true);

-- rulebook_documents ---------------------------------------------------------
alter table rulebook_documents enable row level security;
drop policy if exists "owners manage their rulebooks" on rulebook_documents;
create policy "owners manage their rulebooks" on rulebook_documents for all
	using (owner_id = auth.uid())
	with check (owner_id = auth.uid());

drop policy if exists "public rulebooks are readable" on rulebook_documents;
create policy "public rulebooks are readable" on rulebook_documents for select
	using (visibility = 'public');

-- rule_chunks ----------------------------------------------------------------
alter table rule_chunks enable row level security;
drop policy if exists "chunks readable via their document" on rule_chunks;
create policy "chunks readable via their document" on rule_chunks for select
	using (
		exists (
			select 1 from rulebook_documents d
			where d.id = rule_chunks.document_id
				and (d.owner_id = auth.uid() or d.visibility = 'public')
		)
	);

drop policy if exists "chunks written by document owner" on rule_chunks;
create policy "chunks written by document owner" on rule_chunks for insert
	with check (
		exists (
			select 1 from rulebook_documents d
			where d.id = rule_chunks.document_id and d.owner_id = auth.uid()
		)
	);

drop policy if exists "chunks deleted by document owner" on rule_chunks;
create policy "chunks deleted by document owner" on rule_chunks for delete
	using (
		exists (
			select 1 from rulebook_documents d
			where d.id = rule_chunks.document_id and d.owner_id = auth.uid()
		)
	);

-- house_rules ----------------------------------------------------------------
alter table house_rules enable row level security;
drop policy if exists "public house rules readable" on house_rules;
create policy "public house rules readable" on house_rules for select
	using (visibility = 'public' or author_id = auth.uid());

drop policy if exists "authors create house rules" on house_rules;
create policy "authors create house rules" on house_rules for insert
	with check (author_id = auth.uid());

drop policy if exists "authors update their house rules" on house_rules;
create policy "authors update their house rules" on house_rules for update
	using (author_id = auth.uid())
	with check (author_id = auth.uid());

drop policy if exists "authors delete their house rules" on house_rules;
create policy "authors delete their house rules" on house_rules for delete
	using (author_id = auth.uid());

-- Membership checks used by RLS policies must not query group_members recursively.
create or replace function is_active_group_member(target_group uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
	select exists (
		select 1 from group_members m
		where m.group_id = target_group
			and m.user_id = (select auth.uid())
			and m.status = 'active'
	)
$$;
revoke all on function is_active_group_member(uuid) from public;
grant execute on function is_active_group_member(uuid) to authenticated;

-- profiles ---------------------------------------------------------------------
alter table profiles enable row level security;
drop policy if exists "users manage their profile" on profiles;
drop policy if exists "users read their profile" on profiles;
create policy "users read their profile" on profiles for select
	using (user_id = (select auth.uid()));
drop policy if exists "users create their profile" on profiles;
create policy "users create their profile" on profiles for insert
	with check (user_id = (select auth.uid()));
drop policy if exists "users update their profile" on profiles;
create policy "users update their profile" on profiles for update
	using (user_id = (select auth.uid()))
	with check (user_id = (select auth.uid()));
drop policy if exists "users delete their profile" on profiles;
create policy "users delete their profile" on profiles for delete
	using (user_id = (select auth.uid()));

drop policy if exists "members read co-member profiles" on profiles;
create policy "members read co-member profiles" on profiles for select
	using (
		exists (
			select 1 from group_members viewer
			join group_members member on member.group_id = viewer.group_id
			where viewer.user_id = (select auth.uid())
				and viewer.status = 'active'
				and member.user_id = profiles.user_id
				and member.status = 'active'
		)
	);

-- groups ---------------------------------------------------------------------
alter table groups enable row level security;
drop policy if exists "members read their groups" on groups;
create policy "members read their groups" on groups for select
	using (is_active_group_member(groups.id));

drop policy if exists "owners create groups" on groups;
create policy "owners create groups" on groups for insert
	with check (owner_id = auth.uid());

drop policy if exists "owners update their groups" on groups;
create policy "owners update their groups" on groups for update
	using (owner_id = auth.uid())
	with check (owner_id = auth.uid());

drop policy if exists "owners delete their groups" on groups;
create policy "owners delete their groups" on groups for delete
	using (owner_id = auth.uid());

-- group_members ----------------------------------------------------------------
alter table group_members enable row level security;
drop policy if exists "members see co-members" on group_members;
create policy "members see co-members" on group_members for select
	using (
		is_active_group_member(group_members.group_id)
		or (user_id = (select auth.uid()) and status = 'pending')
	);

drop policy if exists "owners manage members" on group_members;
create policy "owners manage members" on group_members for insert
	with check (
		exists (
			select 1 from groups g
			where g.id = group_members.group_id and g.owner_id = (select auth.uid())
		)
	);

drop policy if exists "owners remove members" on group_members;
create policy "owners remove members" on group_members for delete
	using (
		exists (
			select 1 from groups g
			where g.id = group_members.group_id and g.owner_id = (select auth.uid())
				and group_members.role <> 'owner' and group_members.user_id <> g.owner_id
		)
	);
drop policy if exists "members update own membership" on group_members;
drop policy if exists "members accept own invitation" on group_members;

drop policy if exists "owners manage membership status" on group_members;
create policy "owners manage membership status" on group_members for update
	using (
		exists (
			select 1 from groups g
			where g.id = group_members.group_id and g.owner_id = (select auth.uid())
		)
		and group_members.role <> 'owner' and group_members.user_id <> (select auth.uid())
	)
	with check (
		role = 'member'
		and user_id <> (select auth.uid())
		and exists (
			select 1 from groups g
			where g.id = group_members.group_id and g.owner_id = (select auth.uid())
		)
	);

-- group_invites ----------------------------------------------------------------
alter table group_invites enable row level security;
drop policy if exists "owners manage invites" on group_invites;
drop policy if exists "owners read group invitations" on group_invites;
create policy "owners read group invitations" on group_invites for select
	using (
		exists (select 1 from groups g where g.id = group_id and g.owner_id = (select auth.uid()))
	);

drop policy if exists "owners create invitations" on group_invites;
create policy "owners create invitations" on group_invites for insert
	with check (
		invited_by = (select auth.uid())
		and exists (select 1 from groups g where g.id = group_id and g.owner_id = (select auth.uid()))
	);

drop policy if exists "owners update invitations" on group_invites;
create policy "owners update invitations" on group_invites for update
	using (
		exists (select 1 from groups g where g.id = group_id and g.owner_id = (select auth.uid()))
	)
	with check (
		invited_by = (select auth.uid())
		and exists (select 1 from groups g where g.id = group_id and g.owner_id = (select auth.uid()))
	);

drop policy if exists "owners delete invitations" on group_invites;
create policy "owners delete invitations" on group_invites for delete
	using (
		exists (select 1 from groups g where g.id = group_id and g.owner_id = (select auth.uid()))
	);

-- plays -----------------------------------------------------------------------
alter table plays enable row level security;
drop policy if exists "members read plays" on plays;
create policy "members read plays" on plays for select
	using (
		exists (
			select 1 from group_members m
			where m.group_id = plays.group_id and m.user_id = auth.uid() and m.status = 'active'
		)
	);

drop policy if exists "members log plays" on plays;
create policy "members log plays" on plays for insert
	with check (
		logged_by = auth.uid()
		and exists (
			select 1 from group_members m
			where m.group_id = plays.group_id and m.user_id = auth.uid() and m.status = 'active'
		)
	);

drop policy if exists "loggers delete their plays" on plays;
create policy "loggers delete their plays" on plays for delete
	using (logged_by = auth.uid());

-- play_results ------------------------------------------------------------------
alter table play_results enable row level security;
drop policy if exists "members read results" on play_results;
create policy "members read results" on play_results for select
	using (
		exists (
			select 1 from plays p
			join group_members m on m.group_id = p.group_id
			where p.id = play_results.play_id and m.user_id = auth.uid() and m.status = 'active'
		)
	);

drop policy if exists "loggers write results" on play_results;
create policy "loggers write results" on play_results for insert
	with check (
		exists (
			select 1 from plays p
			join group_members m on m.group_id = p.group_id
			where p.id = play_results.play_id
				and p.logged_by = auth.uid()
				and m.user_id = auth.uid()
				and m.status = 'active'
		)
	);

drop policy if exists "loggers delete results" on play_results;
create policy "loggers delete results" on play_results for delete
	using (
		exists (select 1 from plays p where p.id = play_results.play_id and p.logged_by = auth.uid())
	);

-- chat --------------------------------------------------------------------------
alter table chat_threads enable row level security;
drop policy if exists "users own their threads" on chat_threads;
create policy "users own their threads" on chat_threads for all
	using (user_id = auth.uid())
	with check (user_id = auth.uid());

alter table chat_messages enable row level security;
drop policy if exists "users read own messages" on chat_messages;
create policy "users read own messages" on chat_messages for select
	using (
		exists (select 1 from chat_threads t where t.id = chat_messages.thread_id and t.user_id = auth.uid())
	);

drop policy if exists "users write own messages" on chat_messages;
create policy "users write own messages" on chat_messages for insert
	with check (
		exists (select 1 from chat_threads t where t.id = chat_messages.thread_id and t.user_id = auth.uid())
	);

drop policy if exists "users delete own messages" on chat_messages;
create policy "users delete own messages" on chat_messages for delete
	using (
		exists (select 1 from chat_threads t where t.id = chat_messages.thread_id and t.user_id = auth.uid())
	);

-- app_meta ---------------------------------------------------------------------
-- Placeholder table: deny everyone via RLS (service role bypasses it anyway).
alter table app_meta enable row level security;
