<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import { Button } from '#lib/components/ui/button';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card';
	import { Input } from '#lib/components/ui/input';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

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
			<h2 class="text-2xl">Your rulebooks</h2>
			<Badge variant="secondary">{data.embedder}</Badge>
		</div>
		<p class="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
			Your uploads stay private to you. The badge shows which embedding provider is active.
		</p>

		{#if form?.success}
			<p class="mt-4 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
				{form.success}
			</p>
		{:else if form?.ingest}
			<p class="mt-4 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
				{form.ingest}
			</p>
		{/if}

		{#if data.documents.length > 0}
			<ul class="mt-4 divide-y divide-border/70 rounded-lg border border-border/80 bg-card/60">
				{#each data.documents as doc (doc.id)}
					<li class="flex items-center gap-4 px-4 py-3">
						<div class="min-w-0 flex-1">
							<a href={`/debug/chunks?document=${doc.id}`} class="font-medium hover:underline">
								{doc.title}
							</a>
							<p class="text-xs text-muted-foreground">
								{doc.chunkCount} chunks · indexed {doc.createdAt.toLocaleDateString('en-GB', {
									day: 'numeric',
									month: 'short'
								})}
							</p>
						</div>
						<Badge variant={doc.status === 'ready' ? 'default' : 'secondary'}>{doc.status}</Badge>
					</li>
				{/each}
			</ul>
		{/if}

		<div class="mt-6 grid gap-4 sm:grid-cols-2">
			<Card>
				<CardHeader>
					<CardTitle class="text-lg">Paste rule text</CardTitle>
				</CardHeader>
				<CardContent>
					<form method="POST" action="?/ingestText" class="space-y-3">
						<Input name="title" placeholder="e.g. Terraforming Mars rulebook" required />
						<textarea
							name="text"
							required
							rows="6"
							placeholder="Paste the rule text here. Mark pages with [[page 12]] on its own line."
							class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
						></textarea>
						<Button type="submit" size="sm">Index pasted text</Button>
					</form>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle class="text-lg">Upload PDF</CardTitle>
				</CardHeader>
				<CardContent>
					<form method="POST" action="?/uploadPdf" enctype="multipart/form-data" class="space-y-3">
						<Input name="title" placeholder="Title (optional)" />
						<input
							type="file"
							name="file"
							accept="application/pdf"
							required
							class="w-full text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-sm"
						/>
						<p class="text-xs text-muted-foreground">Max 15 MB. Pages become citations.</p>
						<Button type="submit" size="sm">Upload and index</Button>
					</form>
				</CardContent>
			</Card>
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
			<div class="mt-4 rounded-lg border border-dashed border-border bg-card/50 px-6 py-10 text-center">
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
