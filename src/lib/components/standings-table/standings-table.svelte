<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import type { StandingRow } from '#lib/server/standings';
	import { displayName } from '#lib/display';

	let { standings, totalPlays }: { standings: StandingRow[]; totalPlays: number } = $props();

	const playerName = (row: StandingRow) => displayName(row, row.userId);
	const formatRate = (rate: number) => `${(rate * 100).toLocaleString('en', { maximumFractionDigits: 1 })}%`;
</script>

{#if totalPlays === 0}
	<div class="rounded-[var(--radius)] border border-dashed border-border bg-card/50 px-6 py-8" data-slot="standings-empty">
		<p class="font-display text-xl">The table is level until the first play.</p>
		<p class="mt-2 max-w-lg text-sm text-muted-foreground">Log a game night to see wins, win rates, second places and current streaks here.</p>
	</div>
{:else}
	<div class="relative w-full min-w-0 max-w-full overflow-x-auto rounded-[var(--radius)] border border-border bg-card" data-slot="standings-table" role="region" aria-label="Standings, scrolls sideways on narrow screens">
		<table class="w-full min-w-[32rem] border-collapse text-sm">
			<caption class="sr-only">Derived standings from {totalPlays} recorded {totalPlays === 1 ? 'play' : 'plays'}. Win rate is wins divided by plays for each player.</caption>
			<thead class="bg-muted/50 font-mono text-[0.7rem] uppercase tracking-[0.18em] text-muted-foreground">
				<tr class="border-b border-border">
					<th scope="col" class="sticky left-0 z-10 bg-muted py-3 pl-4 pr-3 text-left font-normal">Player</th>
					<th scope="col" class="px-2 py-3 text-right font-normal">Wins</th>
					<th scope="col" class="min-w-[6.75rem] px-3 py-3 text-right font-normal">Win rate</th>
					<th scope="col" class="px-2 py-3 text-right font-normal">Seconds</th>
					<th scope="col" class="py-3 pl-2 pr-4 text-right font-normal">Streak</th>
				</tr>
			</thead>
			<tbody class="divide-y divide-border/70">
				{#each standings as row (row.userId)}
					<tr class="group transition-colors hover:bg-muted/60">
						<th scope="row" class="sticky left-0 z-10 max-w-48 break-all bg-card py-3 pl-4 pr-3 text-left font-medium group-hover:bg-muted">
							<span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
								{playerName(row)}
								{#if row.currentStreak >= 2}<Badge variant="secondary">On a run</Badge>{/if}
							</span>
						</th>
						<td class="px-2 py-3 text-right font-mono tabular-nums">{row.wins}</td>
						<td class="px-3 py-3">
							<div class="flex items-center justify-end gap-2">
								<span class="w-9 text-right font-mono tabular-nums">{formatRate(row.winRate)}</span>
								<span class="h-1.5 w-12 shrink-0 overflow-hidden rounded-[var(--radius)] bg-muted" aria-hidden="true">
									<span class="block h-full bg-primary" style:width={`${row.winRate * 100}%`}></span>
								</span>
							</div>
						</td>
						<td class="px-2 py-3 text-right font-mono tabular-nums">{row.secondPlaces}</td>
						<td class="py-3 pl-2 pr-4 text-right font-mono tabular-nums">
							{#if row.currentStreak === 0}<span aria-label="No active win streak" class="text-muted-foreground">—</span>{:else}<span aria-label={`${row.currentStreak} consecutive ${row.currentStreak === 1 ? 'win' : 'wins'}`}>{row.currentStreak}</span>{/if}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
	<p class="mt-3 text-xs leading-relaxed text-muted-foreground">Win rate is a player’s wins divided by their plays. A streak counts consecutive wins from their latest play. Shared placements count for each player. On narrow screens, scroll the table sideways to see every column.</p>
{/if}
