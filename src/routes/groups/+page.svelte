<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import { Button } from '#lib/components/ui/button';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card';
	import { Input } from '#lib/components/ui/input';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Groups · Board Game Central</title></svelte:head>

<div class="mx-auto w-full max-w-5xl px-6 py-12">
	<header class="flex flex-wrap items-end justify-between gap-4 border-b border-border/80 pb-6">
		<div>
			<h1 class="text-3xl tracking-tight">Your table</h1>
			<p class="mt-2 max-w-lg text-sm text-muted-foreground">
				A group is your regular table: the people you play with, every game night you log, and the
				standings that follow.
			</p>
		</div>
	</header>

	{#if form?.joined}
		<div class="mt-6 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
			You joined <span class="font-medium">{form.joined}</span>.
		</div>
	{:else if form?.created}
		<div class="mt-6 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
			<p>
				Created <span class="font-medium">{form.created}</span>. Share the invite code
				<span class="font-mono tracking-wider">{form.inviteCode}</span> with your table.
			</p>
		</div>
	{:else if form?.error}
		<p class="mt-6 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
			{form.error}
		</p>
	{/if}

	{#if form?.join}
		<p class="mt-4 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
			{form.join}
		</p>
	{/if}

	{#if data.groups.length === 0}
		<div class="mt-10 rounded-lg border border-dashed border-border bg-card/50 px-8 py-14 text-center">
			<p class="font-display text-xl">No tables yet</p>
			<p class="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
				When you create a group you can invite the rest of the table by email and start logging plays
				the same evening.
			</p>
		</div>
	{:else}
		<ul class="mt-8 grid gap-4 sm:grid-cols-2">
			{#each data.groups as group (group.id)}
				<Card>
					<CardHeader class="flex flex-row items-baseline justify-between gap-4">
						<CardTitle class="text-lg">
							<a href={`/groups/${group.id}`} class="hover:underline">{group.name}</a>
						</CardTitle>
						<Badge variant="secondary" class={group.role === 'owner' ? 'bg-accent/15 text-accent' : ''}>
							{group.role === 'owner' ? 'Owner' : 'Member'}
						</Badge>
					</CardHeader>
					<CardContent class="space-y-1 text-sm text-muted-foreground">
						<p>
							{group.memberCount}
							{group.memberCount === 1 ? 'member' : 'members'}
						</p>
						{#if group.pendingInvites > 0}
							<p class="text-accent-foreground">
								{group.pendingInvites} {group.pendingInvites === 1 ? 'invitation needs your answer' : 'invitations need your answer'}
							</p>
						{/if}
						<p class="font-mono text-xs uppercase tracking-widest">
							Invite code <span class="text-foreground">{group.inviteCode}</span>
						</p>
					</CardContent>
				</Card>
			{/each}
		</ul>
	{/if}

	<div class="mt-10 grid gap-4 sm:grid-cols-2">
		<Card>
			<CardHeader>
				<CardTitle class="text-lg">Join with an invite code</CardTitle>
			</CardHeader>
			<CardContent>
				<form method="POST" action="?/join" class="flex items-end gap-3">
					<div class="min-w-0 flex-1 space-y-1.5">
						<label class="block text-sm font-medium" for="invite-code">Invite code</label>
						<Input
							id="invite-code"
							name="inviteCode"
							placeholder="e.g. ABCD2345"
							required
							maxlength={8}
							class="font-mono uppercase tracking-widest"
						/>
					</div>
					<Button type="submit" size="sm">Join</Button>
				</form>
			</CardContent>
		</Card>

		<Card>
			<CardHeader>
				<CardTitle class="text-lg">Create a group</CardTitle>
		</CardHeader>
		<CardContent>
				<form method="POST" action="?/create" class="flex items-end gap-3">
					<div class="min-w-0 flex-1 space-y-1.5">
						<label class="block text-sm font-medium" for="group-name">Group name</label>
						<Input id="group-name" name="name" placeholder="e.g. Thursday Night Crew" required maxlength={60} />
					</div>
					<Button type="submit" size="sm">Create group</Button>
				</form>
			</CardContent>
		</Card>
	</div>
</div>
