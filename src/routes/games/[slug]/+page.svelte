<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import { Button } from '#lib/components/ui/button';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const meta = $derived(
		[
			data.game.minPlayers && data.game.maxPlayers
				? `${data.game.minPlayers}–${data.game.maxPlayers} players`
				: null,
			data.game.playtimeMinutes ? `~${data.game.playtimeMinutes} min` : null,
			data.game.publisher,
			data.game.year ? String(data.game.year) : null
		].filter(Boolean)
	);
</script>

<svelte:head><title>{data.game.name} · Board Game Central</title></svelte:head>

<div class="mx-auto w-full max-w-4xl px-6 py-12">
	<nav class="text-sm text-muted-foreground">
		<a href="/games" class="hover:text-foreground">← Your shelf</a>
	</nav>

	<header class="mt-6 border-b border-border/80 pb-8">
		<h1 class="text-4xl tracking-tight">{data.game.name}</h1>
		<div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
			{#each meta as item}
				<span>{item}</span>
				<span aria-hidden="true">·</span>
			{/each}
		</div>
		{#if data.game.editionNote}
			<p class="mt-4 max-w-xl text-sm italic text-muted-foreground">{data.game.editionNote}</p>
		{/if}
	</header>

	<section class="mt-10">
		<h2 class="text-2xl">Ask the rulebook</h2>
		<p class="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
			Chat that answers from your own rulebook and quotes the section it used. House rules show up
			separately, clearly labelled.
		</p>
		<div class="mt-4">
			<Button size="sm" disabled title="Rule chat lands in the next build step">
				Start a rule conversation
			</Button>
		</div>
	</section>

	<section class="mt-12">
		<div class="flex items-baseline justify-between gap-4">
			<h2 class="text-2xl">House rules</h2>
			{#if data.houseRules.length > 0}
				<Badge variant="secondary">{data.houseRules.length}</Badge>
			{/if}
		</div>

		{#if data.houseRules.length === 0}
			<div
				class="mt-4 rounded-lg border border-dashed border-border bg-card/50 px-6 py-10 text-center"
			>
				<p class="text-foreground/80">No house rules for this game yet.</p>
				<p class="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
					When your table settles a dispute your own way, write it down here — it becomes a
					searchable answer for the whole group.
				</p>
			</div>
		{:else}
			<div class="mt-4 space-y-3">
				{#each data.houseRules as rule (rule.id)}
					<Card>
						<CardHeader>
							<CardTitle class="text-lg">{rule.title}</CardTitle>
						</CardHeader>
						<CardContent class="text-sm leading-relaxed text-muted-foreground">
							{rule.body}
						</CardContent>
					</Card>
				{/each}
			</div>
		{/if}
	</section>
</div>
