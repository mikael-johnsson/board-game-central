<script lang="ts">
	import { PlayLogCard } from '#lib/components/play-log-card';
	import { StandingsTable } from '#lib/components/standings-table';
	import { Badge } from '#lib/components/ui/badge';
	import { Button } from '#lib/components/ui/button';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card';
	import { Input } from '#lib/components/ui/input';
	import type { PlayFormValues } from '#lib/server/plays';
	import { displayName } from '#lib/display';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isPending = $derived(data.group.status === 'pending');
	const pendingInvitee = $derived(data.group.status === 'pending' && data.group.role === 'member');
	const activeMembers = $derived(data.members.filter((member) => member.status === 'active'));
	const savedPlay = $derived(form && 'playValues' in form && form.playValues ? form.playValues as PlayFormValues : undefined);
	const playerName = (person: { email: string | null; username?: string | null }, userId: string) => displayName(person, userId);
	const savedPlacement = (userId: string) => savedPlay?.results.find((result) => result.userId === userId)?.placement ?? '';
	const savedScore = (userId: string) => savedPlay?.results.find((result) => result.userId === userId)?.score ?? '';
</script>

<svelte:head><title>{data.group.name} · Groups · Board Game Central</title></svelte:head>

<div class="mx-auto w-full max-w-4xl px-6 py-12">
	<nav class="text-sm text-muted-foreground">
		<a href="/groups" class="hover:text-foreground">← Your tables</a>
	</nav>

	<header class="mt-6 flex flex-wrap items-end justify-between gap-4 border-b border-border/80 pb-6">
		<div>
			<h1 class="text-3xl tracking-tight">{data.group.name}</h1>
			<p class="mt-2 text-sm text-muted-foreground">
				{data.group.role === 'owner' ? 'You own this table.' : 'You are a member of this table.'}
			</p>
		</div>
		<Badge variant="secondary" class={data.group.role === 'owner' ? 'bg-accent/15 text-accent' : ''}>
			{data.group.role === 'owner' ? 'Owner' : 'Member'}
		</Badge>
	</header>

	{#if form?.playSuccess}
		<p role="status" class="mt-6 rounded-[var(--radius)] border border-primary/30 bg-primary/5 px-4 py-3 text-sm">{form.playSuccess}</p>
	{/if}
	{#if form?.play}
		<p role="alert" class="mt-6 rounded-[var(--radius)] border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{form.play}</p>
	{/if}
	{#if form?.acceptSuccess}
		<p role="status" class="mt-6 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">{form.acceptSuccess}</p>
	{/if}
	{#if form?.inviteSuccess}
		<p role="status" class="mt-6 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">{form.inviteSuccess}</p>
	{/if}
	{#if form?.inviteActionSuccess}
		<p role="status" class="mt-6 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">{form.inviteActionSuccess}</p>
	{/if}
	{#if form?.invite}
		<p role="alert" class="mt-6 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{form.invite}</p>
	{/if}
	{#if form?.inviteAction}
		<p role="alert" class="mt-6 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{form.inviteAction}</p>
	{/if}
	{#if form?.accept}
		<p role="alert" class="mt-6 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{form.accept}</p>
	{/if}
	{#if form?.leave}
		<p role="alert" class="mt-6 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{form.leave}</p>
	{/if}

	{#if isPending}
		<section class="mt-6 rounded-md border border-accent/40 bg-accent/10 px-4 py-4">
			<p class="text-sm">You have been invited to join this table. Accept to become an active member.</p>
			<form method="POST" action="?/accept" class="mt-3">
				<Button type="submit" size="sm">Accept invitation</Button>
			</form>
		</section>
	{:else}
		{#if !pendingInvitee}
			<section class="mt-10 min-w-0" aria-labelledby="standings-heading">
				<div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
					<h2 id="standings-heading" class="text-2xl">Standings</h2>
					{#if !data.standingsError && data.plays.length > 0}
						<p class="font-mono text-[0.7rem] uppercase tracking-[0.2em] text-muted-foreground">From {data.plays.length} {data.plays.length === 1 ? 'play' : 'plays'}</p>
					{/if}
				</div>
				{#if data.standingsError}
					<p role="alert" class="mt-4 rounded-[var(--radius)] border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">Standings could not be calculated. Reload the page to try again.</p>
				{:else if data.standings.length === 0}
					<div class="mt-4 rounded-[var(--radius)] border border-dashed border-border bg-card/50 px-6 py-8">
						<p class="font-display text-xl">No active players to rank yet.</p>
						<p class="mt-2 text-sm text-muted-foreground">Standings will appear here once active members have recorded plays.</p>
					</div>
				{:else}
					<div class="mt-4 w-full min-w-0 max-w-full">
						<StandingsTable standings={data.standings} totalPlays={data.plays.length} />
					</div>
				{/if}
			</section>
		{/if}

		<section class="mt-10 min-w-0" aria-labelledby="play-history-heading">
			<h2 id="play-history-heading" class="text-2xl">Play history</h2>
			{#if data.playsError}
				<p role="alert" class="mt-4 rounded-[var(--radius)] border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">Play history could not be loaded. Reload the page to try again.</p>
			{:else if data.plays.length === 0}
				<div class="mt-4 rounded-[var(--radius)] border border-dashed border-border bg-card/50 px-6 py-8">
					<p class="font-display text-xl">No plays at this table yet.</p>
					<p class="mt-2 text-sm text-muted-foreground">The next game night will appear here, with every player’s placement.</p>
				</div>
			{:else}
				<div class="mt-4 grid grid-cols-1 gap-4">
					{#each data.plays as play (play.id)}
						<PlayLogCard {play} />
					{/each}
				</div>
			{/if}
		</section>

		<section class="mt-12 border-t border-border/80 pt-8" aria-labelledby="log-play-heading">
			<h2 id="log-play-heading" class="text-2xl">Log a play</h2>
			{#if data.games.length === 0}
				<p role="alert" class="mt-4 rounded-[var(--radius)] border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">No games are available to log right now. Try reloading the page.</p>
			{:else}
				<p class="mt-2 max-w-xl text-sm text-muted-foreground">Choose the game and date, then enter a placement for everyone who played. Leave a score blank if you did not keep one.</p>
				<form method="POST" action="?/logPlay" class="mt-6 max-w-2xl" aria-describedby="play-placement-help">
					<div class="grid gap-4 sm:grid-cols-2">
						<div class="space-y-1.5">
							<label for="play-game" class="block text-sm font-medium">Game</label>
							<select id="play-game" name="gameId" required class="h-8 w-full min-w-0 rounded-[var(--radius)] border border-input bg-background px-2.5 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">
								<option value="" disabled selected={!savedPlay?.gameId}>Choose a game</option>
								{#each data.games as game (game.id)}
									<option value={game.id} selected={savedPlay?.gameId === game.id}>{game.name}</option>
								{/each}
							</select>
						</div>
						<div class="space-y-1.5">
							<label for="play-date" class="block text-sm font-medium">Date played</label>
							<Input id="play-date" name="playedAt" type="date" required value={savedPlay?.playedAt ?? new Date().toISOString().slice(0, 10)} />
						</div>
					</div>
					<fieldset class="mt-6 min-w-0">
						<legend class="text-lg font-medium">Players and placements</legend>
						<p id="play-placement-help" class="mt-1 text-xs leading-relaxed text-muted-foreground">Tick everyone who played. Placement 1 is the winner. Use the same placement for a tie; use consecutive places with no gaps (1, 1, 2 is valid).</p>
						<div class="mt-3 overflow-x-auto rounded-[var(--radius)] border border-border" role="region" aria-label="Players and placements, scrolls sideways on narrow screens">
							<table class="w-full min-w-[24rem] text-sm">
								<thead class="bg-muted/50 font-mono text-[0.7rem] uppercase tracking-[0.2em] text-muted-foreground">
									<tr>
										<th scope="col" class="sticky left-0 z-10 bg-muted py-2 pl-3 pr-2 text-left font-normal">Playing</th>
										<th scope="col" class="px-2 py-2 text-left font-normal">Place</th>
										<th scope="col" class="py-2 pl-2 pr-3 text-left font-normal">Score <span class="font-sans normal-case tracking-normal">(optional)</span></th>
									</tr>
								</thead>
								<tbody class="divide-y divide-border/70">
									{#each activeMembers as member (member.userId)}
										<tr>
											<th scope="row" class="sticky left-0 z-10 max-w-32 break-words bg-card py-2.5 pl-3 pr-2 text-left font-normal sm:max-w-none">
												<label class="flex cursor-pointer items-center gap-2.5">
													<input type="checkbox" name="participantId" value={member.userId} checked={savedPlay ? savedPlay.results.some((result) => result.userId === member.userId) : false} class="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
													<span class="break-words [overflow-wrap:anywhere]">{playerName(member, member.userId)}</span>
												</label>
											</th>
											<td class="px-2 py-2.5">
												<Input name={`placement-${member.userId}`} type="number" inputmode="numeric" min={1} max={20} step={1} value={savedPlacement(member.userId)} aria-label={`Place for ${playerName(member, member.userId)}`} class="w-16 rounded-[var(--radius)] font-mono tabular-nums" />
											</td>
											<td class="py-2.5 pl-2 pr-3">
												<Input name={`score-${member.userId}`} type="number" inputmode="numeric" min={0} max={1000000} step={1} value={savedScore(member.userId)} aria-label={`Score for ${playerName(member, member.userId)} (optional)`} class="w-20 rounded-[var(--radius)] font-mono tabular-nums" />
											</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
					</fieldset>
					<div class="mt-4 space-y-1.5">
						<label for="play-notes" class="block text-sm font-medium">Notes <span class="font-normal text-muted-foreground">(optional)</span></label>
						<textarea id="play-notes" name="notes" rows={2} maxlength={500} placeholder="The final round, a new house rule, anything worth remembering." class="w-full resize-y rounded-[var(--radius)] border border-input bg-background px-2.5 py-2 text-sm placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{savedPlay?.notes ?? ''}</textarea>
					</div>
					<Button type="submit" class="mt-5">Save play</Button>
				</form>
			{/if}
		</section>

		<section class="mt-10">
			<h2 class="text-2xl">Members</h2>
			{#if data.members.length === 0}
				<p class="mt-4 rounded-[var(--radius)] border border-dashed border-border bg-card/50 px-6 py-8 text-sm text-muted-foreground">No members are visible right now. Reload to refresh the table.</p>
			{:else}
			<ul class="mt-4 divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60">
				{#each data.members as member (member.userId)}
					<li class="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
						<span class="min-w-0 flex-1 break-all">{playerName(member, member.userId)}</span>
						<Badge variant={member.status === 'active' ? 'default' : 'secondary'}>
							{member.status === 'active' ? member.role : 'pending'}
						</Badge>
						{#if data.isOwner && member.userId !== data.group.ownerId && member.status === 'active'}
							<form method="POST" action="?/removeMember">
								<input type="hidden" name="memberId" value={member.userId} />
								<Button type="submit" size="xs" variant="outline" aria-label={`Remove ${displayName(member, member.userId)}`}>Remove member</Button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
			{/if}
			<p class="mt-3 font-mono text-xs uppercase tracking-widest text-muted-foreground">
				Invite code <span class="text-foreground">{data.group.inviteCode}</span>
			</p>
		</section>
	{/if}

	{#if data.isOwner}
		<section class="mt-10">
			<h2 class="text-2xl">Invite a player</h2>
			<p class="mt-2 max-w-xl text-sm text-muted-foreground">
				We send an email invitation. The player can sign in and accept it from Groups. Anyone can also join with the invite code.
			</p>
			<form method="POST" action="?/invite" class="mt-4 flex flex-wrap items-end gap-3">
				<div class="min-w-56 flex-1 space-y-1.5">
					<label class="block text-sm font-medium" for="invite-email">Email</label>
					<Input id="invite-email" name="email" type="email" required maxlength={254} value={form?.invite ? (form.inviteEmail ?? '') : ''} placeholder="player@example.com" />
				</div>
				<Button type="submit" size="sm">Send invitation</Button>
			</form>

			{#if data.isOwner && data.invites.length === 0}
				<p class="mt-5 text-sm text-muted-foreground">No invitations yet. Send one above, or share the invite code.</p>
			{:else if data.invites.length > 0}
				<h3 class="mt-6 text-lg">Invitations</h3>
				<ul class="mt-2 divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60 text-sm">
					{#each data.invites as invite (invite.id)}
						<li class="flex flex-wrap items-center gap-3 px-4 py-2">
							<span class="min-w-0 flex-1 truncate">{invite.email}</span>
							<Badge variant={invite.status === 'accepted' ? 'default' : 'secondary'}>{invite.status}</Badge>
							{#if invite.status === 'pending'}
								<form method="POST" action="?/revoke">
									<input type="hidden" name="inviteId" value={invite.id} />
									<Button type="submit" size="xs" variant="outline" aria-label={`Revoke invitation for ${invite.email}`}>Revoke invitation</Button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}

	{#if !data.isOwner && !isPending}
		<section class="mt-10">
			<form method="POST" action="?/leave">
				<Button type="submit" size="sm" variant="outline">Leave this group</Button>
			</form>
		</section>
	{/if}
</div>
