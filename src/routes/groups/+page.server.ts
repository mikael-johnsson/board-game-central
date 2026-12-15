import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.supabaseConfigured && !locals.user) {
		redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	}
	return {};
};
