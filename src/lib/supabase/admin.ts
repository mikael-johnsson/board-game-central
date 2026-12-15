import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { PUBLIC_SUPABASE_URL } from '$app/env/public';
import { SUPABASE_SERVICE_ROLE_KEY } from '$app/env/private';

/**
 * Server-only client for operations the user's session cannot do (Storage uploads
 * for private rulebooks, group invites). Bypasses RLS — never expose to the client
 * and only call it after checking `locals.user` yourself.
 */
export function getAdminSupabase(): SupabaseClient | null {
	if (!PUBLIC_SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return null;
	return createClient(PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
		auth: { persistSession: false }
	});
}
