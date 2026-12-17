<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import { Card, CardContent, CardFooter, CardHeader } from '#lib/components/ui/card';
	import type { PlaySummary } from '#lib/server/plays';

	let { play }: { play: PlaySummary } = $props();

	const date = $derived(play.playedAt.toISOString().slice(0, 10));
	const dateLabel = $derived(new Intl.DateTimeFormat('en', { dateStyle: 'long', timeZone: 'UTC' }).format(play.playedAt));
	const displayName = (email: string | null, userId: string) => email ?? `Player ${userId.slice(0, 8)}`;
	const orderedResults = $derived(
		[...play.results].sort((a, b) => a.placement - b.placement)
	);
	const scores = $derived(play.results.some((result) => result.score !== null));
	const ties = $derived(play.results.filter((result) => result.placement === 1).length > 1);
</script>

<article aria-labelledby={`play-${play.id}`}>
	<Card class="rounded-[var(--radius)] ring-1 ring-border">
		<CardHeader>
			<h3 id={`play-${play.id}`} class="font-display text-2xl leading-snug tracking-tight">
				<a href={`/games/${play.gameSlug}`} class="underline decoration-border underline-offset-4 hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">{play.gameName}</a>
			</h3>
			<p class="font-mono text-[0.7rem] uppercase tracking-[0.2em] text-muted-foreground">
				<time datetime={date}>{dateLabel}</time>
			</p>
		</CardHeader>
		<CardContent>
			<table class="w-full text-sm">
				<caption class="sr-only">Final placements for {play.gameName} on {dateLabel}</caption>
				<thead class="font-mono text-[0.7rem] uppercase tracking-[0.2em] text-muted-foreground">
					<tr class="border-b border-border">
						<th scope="col" class="w-16 pb-2 text-left font-normal">Place</th>
						<th scope="col" class="pb-2 pl-3 text-left font-normal">Player</th>
						{#if scores}<th scope="col" class="pb-2 text-right font-normal">Score</th>{/if}
					</tr>
				</thead>
				<tbody class="divide-y divide-border/70">
					{#each orderedResults as result (result.userId)}
						<tr>
							<td class="py-2.5 pr-4 font-mono tabular-nums">{result.placement}</td>
							<th scope="row" class="break-words py-2.5 pl-3 pr-4 text-left font-normal">
								{displayName(result.email, result.userId)}
								{#if result.placement === 1}<span class="ml-2"><Badge variant="default">Winner</Badge></span>{/if}
							</th>
							{#if scores}<td class="py-2.5 text-right font-mono tabular-nums">{result.score ?? '—'}</td>{/if}
						</tr>
					{/each}
				</tbody>
			</table>
			{#if ties}<p class="mt-3 text-xs text-muted-foreground">Shared win. Each player at placement 1 counts as a winner.</p>{/if}
			{#if play.notes}<p class="mt-4 break-words border-l-2 border-border pl-3 text-sm leading-relaxed text-foreground/90">{play.notes}</p>{/if}
		</CardContent>
		<CardFooter class="border-t border-border/70 px-(--card-spacing) py-3 text-xs text-muted-foreground">
			Logged by {displayName(play.loggerEmail, play.loggedBy)}
		</CardFooter>
	</Card>
</article>
