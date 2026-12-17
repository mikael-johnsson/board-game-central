<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import type { Citation } from '#lib/ai/prompts/rules';

	let {
		citation,
		gameName,
		index
	}: {
		citation: Citation;
		gameName: string;
		index: number;
	} = $props();

	const isHouse = $derived(citation.kind === 'house');
	const sourceLine = $derived(
		isHouse
			? [gameName, citation.title ?? citation.section ?? 'House rule'].filter(Boolean).join(' · ')
			: [gameName, citation.section, citation.page ? `p. ${citation.page}` : null]
					.filter(Boolean)
					.join(' · ')
	);
</script>

<figure
	class="border-l-2 {isHouse ? 'border-accent' : 'border-primary'} pl-4"
	data-slot="rule-citation"
>
	<blockquote class="text-sm leading-relaxed text-foreground/90">
		<span class="mr-1.5 font-mono text-[0.7rem] text-muted-foreground">[{index + 1}]</span>
		<span aria-hidden="true">“</span>{citation.quote}<span aria-hidden="true">”</span>
	</blockquote>
	<figcaption class="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
		<span class="font-mono uppercase tracking-widest">{sourceLine}</span>
		<Badge variant={isHouse ? 'secondary' : 'default'} class={isHouse ? 'bg-accent/15 text-accent' : ''}>
			{isHouse ? 'House rule' : 'Official'}
		</Badge>
	</figcaption>
</figure>
