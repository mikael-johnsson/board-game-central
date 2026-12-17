<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import { Button } from '#lib/components/ui/button';
	import type { Citation } from '#lib/ai/prompts/rules';

	let {
		citation,
		gameName,
		gameSlug,
		index
	}: {
		citation: Citation;
		gameName: string;
		gameSlug: string;
		index: number;
	} = $props();

	const isHouse = $derived(citation.kind === 'house');
	const sourceId = $derived(
		isHouse ? (citation.sourceHouseRuleId ?? null) : (citation.sourceChunkId ?? null)
	);
	const sourceLine = $derived(
		isHouse
			? [gameName, citation.title ?? citation.section ?? 'House rule'].filter(Boolean).join(' · ')
			: [gameName, citation.section, citation.page ? `p. ${citation.page}` : null]
					.filter(Boolean)
					.join(' · ')
	);
	const panelId = $derived(`citation-${index}-${sourceId ?? 'excerpt'}`);

	let expanded = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let fullText = $state<string | null>(null);

	async function toggle() {
		if (!sourceId || busy) return;
		if (expanded) {
			expanded = false;
			return;
		}
		if (fullText !== null) {
			expanded = true;
			return;
		}
		busy = true;
		error = null;
		try {
			const response = await fetch(`/games/${encodeURIComponent(gameSlug)}/citations`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ kind: citation.kind, sourceId })
			});
			const body = (await response.json().catch(() => ({}))) as { text?: string; error?: string };
			if (!response.ok || !body.text) throw new Error(body.error ?? 'This source is not available to read right now.');
			fullText = body.text;
			expanded = true;
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<figure
	class="min-w-0 border-l-2 {isHouse ? 'border-accent' : 'border-primary'} pl-4"
	data-slot="rule-citation"
>
	<blockquote id={panelId} class="min-w-0 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90 [overflow-wrap:anywhere]">
		<span class="mr-1.5 font-mono text-[0.7rem] text-muted-foreground">[{index + 1}]</span>
		<span aria-hidden="true">“</span>{expanded && fullText !== null ? fullText : citation.quote}<span aria-hidden="true">”</span>
	</blockquote>
	{#if error}
		<p role="alert" class="mt-2 text-xs text-destructive">{error}</p>
	{/if}
	<figcaption class="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
		<span class="font-mono uppercase tracking-widest">{sourceLine}</span>
		<Badge variant={isHouse ? 'secondary' : 'default'} class={isHouse ? 'bg-accent/15 text-accent' : ''}>
			{isHouse ? 'House rule' : 'Official'}
		</Badge>
		{#if sourceId}
			<Button
				type="button"
				variant="link"
				size="sm"
				class="h-auto p-0 text-xs underline-offset-4"
				aria-expanded={expanded}
				aria-controls={panelId}
				onclick={toggle}
				disabled={busy}
			>
				{busy ? 'Opening…' : expanded ? 'Collapse' : 'Read full quote'}
			</Button>
		{/if}
	</figcaption>
</figure>
