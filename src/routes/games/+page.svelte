<script lang="ts">
	import { Button } from '#lib/components/ui/button';

	const planned = ['Terraforming Mars', 'Monopol', 'Fia med knuff'];
</script>

<svelte:head><title>Games · Board Game Central</title></svelte:head>

<div class="mx-auto w-full max-w-5xl px-6 py-12">
	<header class="flex flex-wrap items-end justify-between gap-4 border-b border-border/80 pb-6">
		<div>
			<h1 class="text-3xl tracking-tight">Your shelf</h1>
			<p class="mt-2 max-w-lg text-sm text-muted-foreground">
				Every game you add lives here with its rulebook, its house rules and the questions you have
				already asked about it.
			</p>
		</div>
		<Button size="sm" disabled title="Adding games lands in the next build step">Add a game</Button>
	</header>

	<div class="mt-10 rounded-lg border border-dashed border-border bg-card/50 px-8 py-14 text-center">
		<p class="font-display text-xl">The shelf is empty</p>
		<p class="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
			Nothing here yet. Once games are in place, each one gets a page with its rulebook and a chat
			that can quote it.
		</p>
		<p class="mt-6 font-mono text-[0.7rem] uppercase tracking-widest text-muted-foreground">
			Coming next: {planned.join(' · ')}
		</p>
	</div>
</div>
