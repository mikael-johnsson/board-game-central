import { createBrowserClient } from '@supabase/ssr';
import { PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_ANON_KEY } from '$app/env/public';

/** Browser Supabase client. Returns null when Supabase is not configured. */
export function createSupabaseBrowserClient() {
	const url = PUBLIC_SUPABASE_URL;
	const anonKey = PUBLIC_SUPABASE_ANON_KEY;
	if (!url || !anonKey) return null;
	return createBrowserClient(url, anonKey);
}
