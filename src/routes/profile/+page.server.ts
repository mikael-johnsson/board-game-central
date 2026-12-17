import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '#lib/server/db';
import { getProfile, ProfileError, saveProfile } from '#lib/server/profiles';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.supabaseConfigured && !locals.user) {
		redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	}
	if (!locals.user) return { profile: null, email: null };
	return {
		profile: await getProfile(getDb(), locals.user.id),
		email: locals.user.email ?? null
	};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) return fail(401, { error: 'Sign in to edit your profile.' });
		const form = await request.formData();
		const username = String(form.get('username') ?? '');
		try {
			const profile = await saveProfile(getDb(), locals.user.id, username);
			return { success: `Username saved as ${profile.username}.`, username: profile.username };
		} catch (err) {
			if (err instanceof ProfileError) {
				return fail(err.code === 'unavailable' ? 503 : err.code === 'taken' ? 409 : 400, {
					error: err.message,
					username
				});
			}
			console.error('[profiles] action failed:', (err as Error).message);
			return fail(503, { error: 'Could not save your username right now. Try again.', username });
		}
	}
};
