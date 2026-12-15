import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Handles both PKCE (`code`) and email OTP (`token_hash`) redirects from Supabase. */
export const GET: RequestHandler = async ({ url, locals }) => {
	const next = url.searchParams.get('next') ?? '/';

	if (!locals.supabase) {
		redirect(303, '/login');
	}

	const code = url.searchParams.get('code');
	if (code) {
		const { error } = await locals.supabase.auth.exchangeCodeForSession(code);
		if (!error) redirect(303, next);
	}

	const tokenHash = url.searchParams.get('token_hash');
	const type = url.searchParams.get('type');
	if (tokenHash && type) {
		const { error } = await locals.supabase.auth.verifyOtp({
			token_hash: tokenHash,
			type: type as 'magiclink' | 'email' | 'recovery' | 'invite' | 'signup' | 'email_change'
		});
		if (!error) redirect(303, next);
	}

	redirect(303, '/login?error=link-expired');
};
