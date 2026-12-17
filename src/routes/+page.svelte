<script lang="ts">
	import { Button } from '#lib/components/ui/button';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card';
</script>

<div class="mx-auto w-full max-w-5xl px-6 py-16 sm:py-24">
	<section class="max-w-2xl">
		<p class="text-[0.7rem] font-medium uppercase tracking-[0.22em] text-accent">
			Rules · House rules · Standings
		</p>
		<h1 class="mt-4 text-4xl leading-[1.05] tracking-tight text-balance sm:text-5xl">
			Ask the rulebook. Then settle who actually won.
		</h1>
		<p class="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
			Board Game Central keeps your shelf, quotes the exact rule when a question comes up at the
			table, and tracks every game night your group plays.
		</p>
		<div class="mt-9 flex flex-wrap items-center gap-3">
			<Button href="/games" size="lg">Browse games</Button>
			<Button href="/groups" size="lg" variant="outline">Start a group</Button>
		</div>
	</section>

	<section class="mt-16 grid gap-5 sm:mt-20 sm:grid-cols-2">
		<Card class="bg-card/80">
			<CardHeader>
				<p class="font-mono text-[0.7rem] uppercase tracking-widest text-muted-foreground">
					The rulebook
				</p>
				<CardTitle class="text-xl">Answers that point at the page</CardTitle>
			</CardHeader>
			<CardContent class="space-y-4 text-sm leading-relaxed text-muted-foreground">
				<p>
					When a rule is unclear, the chat reads your own rulebook and quotes the section it used.
					House rules from other players appear as their own labelled source — never mixed in with
					the official text.
				</p>
				<p class="text-foreground/70">Your latest citation will appear here.</p>
			</CardContent>
		</Card>

		<Card class="bg-card/80">
			<CardHeader>
				<p class="font-mono text-[0.7rem] uppercase tracking-widest text-muted-foreground">
					The table
				</p>
				<CardTitle class="text-xl">Who wins, who is always second</CardTitle>
			</CardHeader>
			<CardContent class="space-y-4 text-sm leading-relaxed text-muted-foreground">
				<p>
					Log a game night in a group and the standings take care of themselves: wins, win rate,
					second places and current streaks per player.
				</p>
				<p class="text-foreground/70">Your latest standings will appear here.</p>
			</CardContent>
		</Card>
	</section>
</div>
