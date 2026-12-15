import { createServerClient } from '@supabase/ssr';
import type { Handle } from '@sveltejs/kit/hooks';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$app/env/public';

/**
 * Attaches a Supabase server client and the current user to every request.
 * When Supabase env vars are missing (or Supabase is unreachable), the app still
 * renders: `locals.supabaseConfigured` tells the UI to show setup notices instead
 * of failing with a 500.
 */
export const handle: Handle = async ({ event, resolve }) => {
	const url = PUBLIC_SUPABASE_URL;
	const anonKey = PUBLIC_SUPABASE_ANON_KEY;
	const configured = Boolean(url && anonKey);

	event.locals.supabaseConfigured = configured;
	event.locals.supabase = null;
	event.locals.user = null;

	if (configured) {
		const supabase = createServerClient(url, anonKey, {
			cookies: {
				getAll: () => event.cookies.getAll(),
				setAll: (cookiesToSet) => {
					for (const { name, value, options } of cookiesToSet) {
						event.cookies.set(name, value, { ...options, path: '/' });
					}
				}
			}
		});

		event.locals.supabase = supabase;

		try {
			const { data } = await supabase.auth.getUser();
			event.locals.user = data.user ?? null;
		} catch (error) {
			// Supabase down or in maintenance: keep the app browsable, log once.
			console.warn('[auth] could not verify session:', (error as Error).message);
		}
	}

	return resolve(event);
};
