import type { LayoutServerLoad } from './$types';
import { getDb } from '#lib/server/db';
import { getProfile } from '#lib/server/profiles';

export const load: LayoutServerLoad = async ({ locals }) => {
	let username: string | null = null;
	if (locals.user) {
		try {
			username = (await getProfile(getDb(), locals.user.id))?.username ?? null;
		} catch (error) {
			console.error('[profiles] layout load failed:', (error as Error).message);
		}
	}
	return { user: locals.user, username, supabaseConfigured: locals.supabaseConfigured };
};
