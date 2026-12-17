<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.document.title} · chunks</title></svelte:head>

<div class="mx-auto w-full max-w-4xl px-6 py-12">
	<nav class="text-sm text-muted-foreground">
		<a href="/" class="hover:text-foreground">← Back</a>
	</nav>

	<header class="mt-6 border-b border-border/80 pb-6">
		<h1 class="text-2xl tracking-tight">{data.document.title}</h1>
		<p class="mt-1 font-mono text-xs text-muted-foreground">
			{data.chunks.length} chunks — this is exactly what retrieval sees
		</p>
	</header>

	{#if data.chunks.length === 0}
		<p class="mt-8 rounded-lg border border-dashed border-border bg-card/50 px-6 py-8 text-sm text-muted-foreground">
			No chunks were stored for this rulebook. Re-index the text to populate retrieval.
		</p>
	{:else}
	<ol class="mt-8 space-y-4">
		{#each data.chunks as chunk (chunk.id)}
			<li class="rounded-lg border border-border/80 bg-card/60 p-4">
				<div class="flex items-center gap-3 text-xs text-muted-foreground">
					<Badge variant="secondary" class="font-mono">#{chunk.ordinal}</Badge>
					{#if chunk.section}
						<span class="font-mono uppercase tracking-widest">{chunk.section}</span>
					{/if}
					{#if chunk.pageFrom}
						<span>page {chunk.pageFrom}{chunk.pageTo && chunk.pageTo !== chunk.pageFrom ? `–${chunk.pageTo}` : ''}</span>
					{/if}
				</div>
				<p class="mt-3 line-clamp-6 whitespace-pre-line text-sm leading-relaxed">
					{chunk.content}
				</p>
			</li>
		{/each}
	</ol>
	{/if}
</div>
