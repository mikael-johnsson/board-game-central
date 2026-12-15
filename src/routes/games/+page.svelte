<script lang="ts">
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Games · Board Game Central</title></svelte:head>

<div class="mx-auto w-full max-w-5xl px-6 py-12">
	<header class="border-b border-border/80 pb-6">
		<h1 class="text-3xl tracking-tight">Your shelf</h1>
		<p class="mt-2 max-w-lg text-sm text-muted-foreground">
			Every game lives here with its rulebook, its house rules and the questions you have already
			asked about it.
		</p>
	</header>

	{#if data.games.length === 0}
		<div class="mt-10 rounded-lg border border-dashed border-border bg-card/50 px-8 py-14 text-center">
			<p class="font-display text-xl">The shelf is empty</p>
			<p class="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
				{data.dbError
					? 'The game list could not be loaded. Check that the database is reachable.'
					: 'Nothing here yet. Once games are in place, each one gets a page with its rulebook and a chat that can quote it.'}
			</p>
		</div>
	{:else}
		<div class="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.games as game (game.id)}
				<a href={`/games/${game.slug}`} class="group">
					<Card class="h-full transition-colors group-hover:border-accent/60">
						<CardHeader>
							<p class="font-mono text-[0.7rem] uppercase tracking-widest text-muted-foreground">
								{game.publisher}
							</p>
							<CardTitle class="text-xl leading-snug">{game.name}</CardTitle>
						</CardHeader>
						<CardContent class="text-sm text-muted-foreground">
							<p>
								{#if game.minPlayers && game.maxPlayers}
									{game.minPlayers}–{game.maxPlayers} players
								{/if}
								{#if game.playtimeMinutes}
									· ~{game.playtimeMinutes} min
								{/if}
								{#if game.year}
									· {game.year}
								{/if}
							</p>
							{#if game.editionNote}
								<p class="mt-2 text-[0.8rem] italic">{game.editionNote}</p>
							{/if}
						</CardContent>
					</Card>
				</a>
			{/each}
		</div>
	{/if}
</div>
