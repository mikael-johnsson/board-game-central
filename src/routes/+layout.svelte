<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	const links = $derived([
		{ href: '/', label: 'Home' },
		{ href: '/games', label: 'Games' },
		{ href: '/groups', label: 'Groups' },
		...(data.user ? [{ href: '/profile', label: 'Profile' }] : [])
	]);

	const isActive = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname.startsWith(href);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>Board Game Central</title>
	<meta
		name="description"
		content="Ask the rulebook, share house rules and keep score on every game night."
	/>
</svelte:head>

<div class="flex min-h-dvh flex-col">
	<header class="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur">
		<div
			class="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3 sm:h-16 sm:flex-nowrap sm:py-0"
		>
			<a href="/" class="flex items-baseline gap-2">
				<span class="font-display text-lg font-medium tracking-tight">Board Game Central</span>
				<span class="mb-0.5 size-1.5 rounded-full bg-accent" aria-hidden="true"></span>
			</a>

			<nav class="order-3 flex w-full items-center gap-1 text-sm sm:order-none sm:w-auto" aria-label="Main">
				{#each links as link}
					{@const active = isActive(link.href)}
					<a
						href={link.href}
						aria-current={active ? 'page' : undefined}
						class="px-2 py-1 transition-colors hover:text-foreground {active
							? 'text-foreground underline decoration-accent decoration-2 underline-offset-8'
							: 'text-muted-foreground'}"
					>
						{link.label}
					</a>
				{/each}
			</nav>

			<div class="ml-auto flex items-center gap-3 text-sm">
				{#if data.user}
					<span class="hidden max-w-48 truncate text-muted-foreground sm:inline"
						>{data.username || data.user.email}</span
					>
					<form method="POST" action="/logout">
						<Button variant="ghost" size="sm" type="submit">Sign out</Button>
					</form>
				{:else}
					<Button href="/login" variant="outline" size="sm">Sign in</Button>
				{/if}
			</div>
		</div>
	</header>

	{#if !data.supabaseConfigured}
		<div class="border-b border-accent/30 bg-accent/10">
			<p class="mx-auto max-w-5xl px-6 py-2 text-xs text-accent-foreground">
				Supabase is not configured. Add <code class="font-mono">PUBLIC_SUPABASE_URL</code> and
				<code class="font-mono">PUBLIC_SUPABASE_ANON_KEY</code> to <code class="font-mono">.env</code> to
				enable accounts.
			</p>
		</div>
	{/if}

	<main class="flex-1">
		{@render children()}
	</main>

	<footer class="border-t border-border/80">
		<div
			class="mx-auto flex w-full max-w-5xl flex-col gap-2 px-6 py-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
		>
			<p>Rules, house rules and standings in one place.</p>
			<p class="font-mono">MVP build</p>
		</div>
	</footer>
</div>
