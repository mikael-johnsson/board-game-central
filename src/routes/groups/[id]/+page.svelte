<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import { Button } from '#lib/components/ui/button';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card';
	import { Input } from '#lib/components/ui/input';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const isPending = $derived(data.group.status === 'pending');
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

	{#if isPending}
		<div class="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-md border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
			<p>You have been invited to join this table. Accept to see its plays and standings.</p>
			<form method="POST" action="?/accept">
				<Button type="submit" size="sm">Accept invitation</Button>
			</form>
		</div>
	{/if}

	{#if form?.acceptSuccess}
		<p class="mt-6 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">{form.acceptSuccess}</p>
	{/if}
	{#if form?.inviteSuccess}
		<p class="mt-6 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">{form.inviteSuccess}</p>
	{/if}
	{#if form?.invite}
		<p class="mt-6 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{form.invite}</p>
	{/if}
	{#if form?.leave}
		<p class="mt-6 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{form.leave}</p>
	{/if}

	<section class="mt-10">
		<h2 class="text-2xl">Members</h2>
		<ul class="mt-4 divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60">
			{#each data.members as member (member.userId)}
				<li class="flex items-center gap-3 px-4 py-3 text-sm">
					<span class="min-w-0 flex-1 truncate">{member.email ?? 'Unknown player'}</span>
					<Badge variant={member.status === 'active' ? 'default' : 'secondary'}>
						{member.status === 'active' ? member.role : 'invited'}
					</Badge>
				</li>
			{/each}
		</ul>
		<p class="mt-3 font-mono text-xs uppercase tracking-widest text-muted-foreground">
			Invite code <span class="text-foreground">{data.group.inviteCode}</span>
		</p>
	</section>

	{#if data.isOwner}
		<section class="mt-10">
			<h2 class="text-2xl">Invite a player</h2>
			<p class="mt-2 max-w-xl text-sm text-muted-foreground">
				They will see this group with an Accept prompt. Anyone can also join with the invite code.
			</p>
			<form method="POST" action="?/invite" class="mt-4 flex flex-wrap items-end gap-3">
				<div class="min-w-56 flex-1 space-y-1.5">
					<label class="block text-sm font-medium" for="invite-email">Email</label>
					<Input id="invite-email" name="email" type="email" required placeholder="player@example.com" />
				</div>
				<Button type="submit" size="sm">Invite</Button>
			</form>

			{#if data.invites.length > 0}
				<h3 class="mt-6 text-lg">Pending invites</h3>
				<ul class="mt-2 divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60 text-sm">
					{#each data.invites as invite (invite.id)}
						<li class="flex items-center justify-between gap-3 px-4 py-2">
							<span class="truncate">{invite.email}</span>
							<Badge variant="secondary">pending</Badge>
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
