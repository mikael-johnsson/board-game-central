<script lang="ts">
	import { Badge } from '#lib/components/ui/badge';
	import { Button } from '#lib/components/ui/button';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card';
	import { Input } from '#lib/components/ui/input';
	import { RuleCitation } from '#lib/components/rule-citation';
	import type { Citation } from '#lib/ai/prompts/rules';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type UiMessage = {
		id: string;
		role: 'user' | 'assistant';
		content: string;
		citations: Citation[];
	};

	let messages = $state<UiMessage[]>([]);
	let threadId = $state<string | null>(null);
	let question = $state('');
	let asking = $state(false);
	let chatError = $state<string | null>(null);
	let messagesSyncedFor = $state<string | null>(null);

	// Hydrate from the server on first render and whenever the game changes.
	$effect.pre(() => {
		if (messagesSyncedFor === data.game.id) return;
		messagesSyncedFor = data.game.id;
		threadId = data.chat.threadId;
		messages = data.chat.messages.map((m) => ({
			id: m.id,
			role: m.role,
			content: m.content,
			citations: m.citations
		}));
	});

	async function ask(event: SubmitEvent) {
		event.preventDefault();
		const text = question.trim();
		if (!text || asking) return;
		chatError = null;
		asking = true;
		question = '';
		const pending: UiMessage = { id: `pending-${Date.now()}`, role: 'assistant', content: '', citations: [] };
		messages = [
			...messages,
			{ id: `user-${Date.now()}`, role: 'user', content: text, citations: [] },
			pending
		];
		const pendingId = pending.id;

		const updatePending = (patch: Partial<UiMessage>) => {
			messages = messages.map((m) => (m.id === pendingId ? { ...m, ...patch } : m));
		};

		try {
			const response = await fetch(`/games/${data.game.slug}/chat`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ question: text, threadId: threadId ?? undefined })
			});

			if (!response.ok || !response.body) {
				const body = await response.json().catch(() => ({ error: 'The rule chat is unavailable.' }));
				throw new Error(body.error ?? 'The rule chat is unavailable.');
			}

			const reader = response.body.getReader();
			const decoder = new TextDecoder();
			let buffer = '';
			let answer = '';

			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				buffer += decoder.decode(value, { stream: true });
				const frames = buffer.split('\n\n');
				buffer = frames.pop() ?? '';
				for (const frame of frames) {
					const line = frame.trim();
					if (!line.startsWith('data: ')) continue;
					const payload = JSON.parse(line.slice(6)) as {
						type: string;
						threadId?: string;
						text?: string;
						citations?: Citation[];
						message?: string;
					};
					if (payload.type === 'thread' && payload.threadId) threadId = payload.threadId;
					if (payload.type === 'delta' && payload.text) {
						answer += payload.text;
						updatePending({ content: answer });
					}
					if (payload.type === 'done') updatePending({ citations: payload.citations ?? [] });
					if (payload.type === 'error') throw new Error(payload.message ?? 'The rule chat failed.');
				}
			}
		} catch (err) {
			chatError = (err as Error).message;
			updatePending({ content: 'That question did not get an answer. Try again.' });
		} finally {
			asking = false;
		}
	}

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

	<section class="mt-10" id="chat">
		<h2 class="text-2xl">Ask the rulebook</h2>
		<p class="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
			Answers come only from your own rulebook and quote the section they used. House rules show
			up separately, clearly labelled.
		</p>

		{#if !data.user}
			<p class="mt-4 rounded-md border border-border/80 bg-card/60 px-4 py-3 text-sm text-muted-foreground">
				<a href={`/login?next=${encodeURIComponent(`/games/${data.game.slug}`)}`} class="underline decoration-accent decoration-2 underline-offset-4">Sign in</a>
				to ask the rulebook. Your questions and rulebooks stay private to you.
			</p>
		{:else}
			<div class="mt-6 space-y-5" aria-live="polite" aria-busy={asking}>
				{#if messages.length === 0}
					<p class="rounded-lg border border-dashed border-border bg-card/50 px-6 py-8 text-center text-sm text-muted-foreground">
						No questions yet. Ask something like "What happens when I pass?"
					</p>
				{/if}

				{#each messages as message (message.id)}
					{#if message.role === 'user'}
						<p class="ml-auto w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground [overflow-wrap:anywhere]">
							{message.content}
						</p>
					{:else}
						<div class="max-w-[90%] space-y-3">
							<p class="whitespace-pre-wrap text-sm leading-relaxed">
								{message.content || 'Reading the rulebook…'}
							</p>
							{#if message.citations.length > 0}
								<div class="space-y-3 border-t border-border/70 pt-4">
									{#each message.citations as citation, index (index)}
										<RuleCitation {citation} gameName={data.game.name} gameSlug={data.game.slug} {index} />
									{/each}
								</div>
							{/if}
						</div>
					{/if}
				{/each}

				{#if chatError}
					<p class="rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
						{chatError}
					</p>
				{/if}

				<form onsubmit={ask} class="flex items-end gap-2 border-t border-border/80 pt-4">
					<label class="sr-only" for="rule-question">Ask a rule question</label>
					<textarea
						id="rule-question"
						bind:value={question}
						rows="2"
						maxlength="500"
						placeholder="Ask a rule question…"
						class="min-h-16 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
						onkeydown={(event) => {
							if (event.key === 'Enter' && !event.shiftKey) {
								event.preventDefault();
								event.currentTarget.form?.requestSubmit();
							}
						}}
					></textarea>
					<Button type="submit" size="sm" disabled={asking || question.trim().length < 3}>
						{asking ? 'Asking…' : 'Ask'}
					</Button>
				</form>
			</div>
		{/if}
	</section>

	<section class="mt-12">
		<div class="flex items-baseline justify-between gap-4">
			<h2 class="text-2xl">Your rulebooks</h2>
			<Badge variant="outline" class="font-mono">Search: {data.embedder}</Badge>
		</div>
		<p class="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
			Your uploads stay private to you. The label shows which search index is active.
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

		{#if data.documents.length === 0 && data.user}
			<p class="mt-4 rounded-lg border border-dashed border-border bg-card/50 px-6 py-6 text-sm text-muted-foreground">
				No rulebooks yet. Paste or upload one below to make chat answers citable.
			</p>
		{:else if data.documents.length > 0}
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

	<section class="mt-12" id="house-rules" aria-labelledby="house-rules-heading">
		<div class="flex items-baseline justify-between gap-4">
			<h2 id="house-rules-heading" class="text-2xl">House rules</h2>
			{#if data.houseRuleCount > 0}
				<Badge variant="secondary">{data.houseRuleCount}</Badge>
			{/if}
		</div>

		{#if form?.houseRuleSuccess}
			<p role="status" class="mt-4 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
				{form.houseRuleSuccess}
			</p>
		{:else if form?.houseRule}
			<p role="alert" class="mt-4 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">
				{form.houseRule}
			</p>
		{/if}

		{#if data.houseRuleCount === 0}
			<div class="mt-4 rounded-lg border border-dashed border-border bg-card/50 px-6 py-10 text-center">
				<p class="font-display text-xl">No house rules for this game yet.</p>
				<p class="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
					When your table settles a dispute your own way, write it down here. It becomes a
					labelled house source in the rule chat for this game.
				</p>
				{#if !data.user}
					<p class="mt-4 text-sm">
						<a href={`/login?next=${encodeURIComponent(`/games/${data.game.slug}#house-rules`)}`} class="underline decoration-accent decoration-2 underline-offset-4">Sign in</a>
						to add one.
					</p>
				{/if}
			</div>
		{:else}
			{#if data.houseRuleTags.length > 0}
				<nav class="mt-5" aria-label="Filter house rules by tag">
					<p class="text-xs uppercase tracking-widest text-muted-foreground">Filter by tag</p>
					<ul class="mt-2 flex flex-wrap gap-2">
						<li>
							<a
								href={`/games/${encodeURIComponent(data.game.slug)}#house-rules`}
								aria-current={!data.selectedTag ? 'true' : undefined}
								class="inline-flex min-h-7 items-center rounded-md border px-2.5 py-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring {!data.selectedTag ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:border-primary/60 hover:text-foreground'}"
							>
								All rules
							</a>
						</li>
						{#each data.houseRuleTags as tag (tag)}
							<li>
								<a
									href={`/games/${encodeURIComponent(data.game.slug)}?${new URLSearchParams({ tag })}#house-rules`}
									aria-current={data.selectedTag?.toLocaleLowerCase('en') === tag.toLocaleLowerCase('en') ? 'true' : undefined}
									class="inline-flex min-h-7 items-center rounded-md border px-2.5 py-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring {data.selectedTag?.toLocaleLowerCase('en') === tag.toLocaleLowerCase('en') ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-muted-foreground hover:border-primary/60 hover:text-foreground'}"
								>
									{tag}
								</a>
							</li>
						{/each}
					</ul>
				</nav>
			{/if}

			{#if data.houseRules.length === 0}
				<div class="mt-6 rounded-lg border border-dashed border-border bg-card/50 px-6 py-10 text-center">
					<p class="font-display text-xl">No house rules match “{data.selectedTag}”.</p>
					<p class="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
						Choose another tag or view all rules. If you wrote a rule, you can edit it to add this tag.
					</p>
					<Button href={`/games/${encodeURIComponent(data.game.slug)}#house-rules`} variant="link" size="sm" class="mt-3">Show all house rules</Button>
				</div>
			{:else}
				<ul class="mt-6 space-y-3">
					{#each data.houseRules as rule (rule.id)}
						<li>
							<Card>
								<CardHeader class="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
									<div class="min-w-0">
										<CardTitle class="text-xl">{rule.title}</CardTitle>
										<p class="mt-1 text-xs text-muted-foreground">
											{rule.authorId === data.user?.id ? 'Written by you' : 'Added by another player'}
										</p>
									</div>
									<Badge variant="secondary" class="bg-accent/15 text-accent">House rule</Badge>
								</CardHeader>
								<CardContent class="space-y-4">
									<p class="whitespace-pre-wrap text-sm leading-relaxed">{rule.body}</p>
									{#if rule.tags.length > 0}
										<ul class="flex flex-wrap gap-2" aria-label="Tags">
											{#each rule.tags as tag (tag)}
												<li><Badge variant="outline">{tag}</Badge></li>
											{/each}
										</ul>
									{/if}
									{#if rule.authorId === data.user?.id}
										<details class="mt-4" open={form?.editingRuleId === rule.id}>
											<summary class="inline-flex min-h-8 cursor-pointer items-center text-sm font-medium text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Edit rule</summary>
											<form method="POST" action="?/updateHouseRule" class="mt-3 space-y-3">
												<input type="hidden" name="ruleId" value={rule.id} />
												<label class="block text-sm font-medium" for={`edit-title-${rule.id}`}>Title</label>
												<Input id={`edit-title-${rule.id}`} name="title" value={form?.editingRuleId === rule.id ? (form.houseRuleFields?.title ?? rule.title) : rule.title} required maxlength={120} />
												<label class="block text-sm font-medium" for={`edit-body-${rule.id}`}>Your rule</label>
												<textarea id={`edit-body-${rule.id}`} name="body" required rows="3" maxlength={1000} class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">{form?.editingRuleId === rule.id ? (form.houseRuleFields?.body ?? rule.body) : rule.body}</textarea>
												<label class="block text-sm font-medium" for={`edit-tags-${rule.id}`}>Tags <span class="font-normal text-muted-foreground">(optional)</span></label>
												<Input id={`edit-tags-${rule.id}`} name="tags" value={form?.editingRuleId === rule.id ? (form.houseRuleFields?.tags ?? rule.tags.join(', ')) : rule.tags.join(', ')} maxlength={240} placeholder="e.g. Setup, Starting players" />
												<Button type="submit" size="sm">Save changes</Button>
											</form>
											<form method="POST" action="?/deleteHouseRule" class="mt-3">
												<input type="hidden" name="ruleId" value={rule.id} />
												<Button type="submit" variant="destructive" size="sm" aria-label={`Delete ${rule.title}`}>Delete rule</Button>
											</form>
										</details>
									{/if}
								</CardContent>
							</Card>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}

		{#if data.user}
			<Card class="mt-6">
				<CardHeader>
					<CardTitle class="text-lg">Write a house rule</CardTitle>
				</CardHeader>
				<CardContent>
					<form method="POST" action="?/createHouseRule" class="space-y-3">
						<label class="block text-sm font-medium" for="house-title">Title</label>
						<Input id="house-title" name="title" value={(form?.editingRuleId === undefined ? form?.houseRuleFields?.title : '') ?? ''} placeholder="e.g. Draft two cards each" required maxlength={120} />
						<label class="block text-sm font-medium" for="house-body">Your rule</label>
						<textarea
							id="house-body"
							name="body"
							required
							rows="3"
							maxlength="1000"
							placeholder="Write the table's variant in your own words."
							class="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
						>{(form?.editingRuleId === undefined ? form?.houseRuleFields?.body : '') ?? ''}</textarea>
						<label class="block text-sm font-medium" for="house-tags">Tags <span class="font-normal text-muted-foreground">(optional)</span></label>
						<Input id="house-tags" name="tags" value={(form?.editingRuleId === undefined ? form?.houseRuleFields?.tags : '') ?? ''} maxlength={240} placeholder="e.g. Setup, Starting players" aria-describedby="house-tags-help" />
						<p id="house-tags-help" class="text-xs text-muted-foreground">
							Separate tags with commas. Up to 8 tags, each 24 characters or fewer.
						</p>
						<p class="text-xs text-muted-foreground">
							House rules are public for this game and appear in the rule chat, always marked as
							house rules — never as official text.
						</p>
						<Button type="submit" size="sm">Add house rule</Button>
					</form>
				</CardContent>
			</Card>
		{:else}
			<p class="mt-4 text-sm text-muted-foreground">
				<a href={`/login?next=${encodeURIComponent(`/games/${data.game.slug}#house-rules`)}`} class="underline decoration-accent decoration-2 underline-offset-4">Sign in</a>
				to write a house rule.
			</p>
		{/if}
	</section>
</div>
