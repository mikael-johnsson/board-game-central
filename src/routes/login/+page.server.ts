import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) => ({
	configured: locals.supabaseConfigured,
	next: url.searchParams.get('next') ?? '/',
	linkError: url.searchParams.get('error') === 'link-expired'
});

export const actions: Actions = {
	default: async ({ request, locals, url }) => {
		if (!locals.supabase) {
			return fail(400, {
				error: 'Supabase is not configured yet. Add your project keys to .env first.',
				email: ''
			});
		}

		const form = await request.formData();
		const email = String(form.get('email') ?? '').trim();
		const next = String(form.get('next') ?? '/');

		if (!email.includes('@')) {
			return fail(400, { error: 'Enter a valid email address.', email });
		}

		const { error } = await locals.supabase.auth.signInWithOtp({
			email,
			options: {
				emailRedirectTo: `${url.origin}/auth/confirm?next=${encodeURIComponent(next)}`
			}
		});

		if (error) {
			return fail(400, { error: error.message, email });
		}

		return { sent: true, email };
	}
};
