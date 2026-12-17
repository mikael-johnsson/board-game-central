<script lang="ts">
	import { Button } from '#lib/components/ui/button';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card';
	import { Input } from '#lib/components/ui/input';
	import { USERNAME_MAX_LENGTH } from '#lib/display';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const currentUsername = $derived(form && 'username' in form && form.username !== undefined ? form.username : data.profile?.username ?? '');
</script>

<svelte:head><title>Profile · Board Game Central</title></svelte:head>

<div class="mx-auto w-full max-w-2xl px-6 py-12">
	<header class="border-b border-border/80 pb-6">
		<h1 class="text-3xl tracking-tight">Your profile</h1>
		<p class="mt-2 max-w-lg text-sm text-muted-foreground">
			Choose the name your group sees in standings, play history and member lists.
		</p>
	</header>

	{#if !data.email}
		<p class="mt-8 rounded-md border border-dashed border-border bg-card/50 px-6 py-8 text-sm text-muted-foreground">
			Profiles are unavailable while sign-in is not configured. Configure Supabase to choose a username.
		</p>
	{:else}
		{#if form?.success}
			<p role="status" class="mt-6 rounded-md border border-primary/30 bg-primary/5 px-4 py-3 text-sm">{form.success}</p>
		{:else if form?.error}
			<p role="alert" class="mt-6 rounded-md border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm text-destructive">{form.error}</p>
		{/if}

		<Card class="mt-8">
			<CardHeader>
				<CardTitle class="text-xl">Display name</CardTitle>
			</CardHeader>
			<CardContent>
				<form method="POST" class="space-y-4">
					<div class="space-y-1.5">
						<label class="block text-sm font-medium" for="username">Username</label>
						<Input
							id="username"
							name="username"
							value={currentUsername}
							required
							maxlength={USERNAME_MAX_LENGTH}
							autocomplete="nickname"
							placeholder="e.g. Mikael"
							aria-describedby="username-help"
						/>
						<p id="username-help" class="text-xs text-muted-foreground">
							Up to {USERNAME_MAX_LENGTH} characters. Usernames are case-insensitive and visible to active group members.
						</p>
					</div>
					<p class="text-sm text-muted-foreground">
						{#if data.profile}
							Your current username is <span class="font-medium text-foreground">{data.profile.username}</span>.
						{:else}
							You have not set a username yet. Your email remains visible until you do.
						{/if}
					</p>
					<Button type="submit" size="sm">Save username</Button>
				</form>
			</CardContent>
		</Card>
	{/if}
</div>
