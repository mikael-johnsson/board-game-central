<script lang="ts">
	import { Button } from '#lib/components/ui/button';
	import { Input } from '#lib/components/ui/input';
	import { createSupabaseBrowserClient } from '#lib/supabase/client';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let googleBusy = $state(false);

	async function signInWithGoogle() {
		const supabase = createSupabaseBrowserClient();
		if (!supabase || googleBusy) return;
		googleBusy = true;
		try {
			await supabase.auth.signInWithOAuth({
				provider: 'google',
				options: {
					redirectTo: `${location.origin}/auth/confirm?next=${encodeURIComponent(data.next)}`
				}
			});
		} finally {
			googleBusy = false;
		}
	}
</script>

<svelte:head><title>Sign in · Board Game Central</title></svelte:head>

<div class="mx-auto flex w-full max-w-md flex-col px-6 py-20">
	<h1 class="text-3xl tracking-tight">Sign in</h1>
	<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
		We send a one-time link to your email. No password to remember before game night.
	</p>

	{#if !data.configured}
		<p class="mt-8 rounded-md border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
			Supabase is not configured yet, so sign-in is disabled. Add your project URL and anon key to
			<code class="font-mono text-xs">.env</code> and restart the dev server.
		</p>
	{:else if form?.sent}
		<div class="mt-8 rounded-md border border-primary/30 bg-primary/5 px-4 py-4 text-sm">
			<p class="font-medium">Check your inbox</p>
			<p class="mt-1 text-muted-foreground">
				We sent a sign-in link to <span class="text-foreground">{form.email}</span>. It expires in an
				hour.
			</p>
		</div>
	{:else}
		<form method="POST" class="mt-8 space-y-4">
			<input type="hidden" name="next" value={data.next} />
			<label class="block text-sm font-medium" for="email">Email</label>
			<Input id="email" name="email" type="email" required placeholder="you@example.com" />
			{#if form?.error}
				<p class="text-sm text-destructive">{form.error}</p>
			{/if}
			<Button type="submit" size="lg" class="w-full">Send sign-in link</Button>

			<div class="flex items-center gap-3 pt-2 text-[0.7rem] uppercase tracking-widest text-muted-foreground">
				<span class="h-px flex-1 bg-border"></span>
				or
				<span class="h-px flex-1 bg-border"></span>
			</div>

			<Button
				type="button"
				variant="outline"
				size="lg"
				class="w-full"
				onclick={signInWithGoogle}
				disabled={!data.configured || googleBusy}
			>
				{googleBusy ? 'Redirecting…' : 'Continue with Google'}
			</Button>
		</form>
	{/if}

	{#if data.linkError}
		<p class="mt-4 text-sm text-destructive">
			That link has expired. Enter your email again to get a fresh one.
		</p>
	{/if}
</div>
