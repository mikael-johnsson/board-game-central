<script lang="ts">
	import { Button } from '#lib/components/ui/button';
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
		<Button size="sm" disabled title="Groups arrive once the domain schema is in place"
			>Create a group</Button
		>
	</header>

	<div class="mt-10 rounded-lg border border-dashed border-border bg-card/50 px-8 py-14 text-center">
		<p class="font-display text-xl">No tables yet</p>
		<p class="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
			When you create a group you can invite the rest of the table by email and start logging plays
			the same evening.
		</p>
	</div>
</div>
