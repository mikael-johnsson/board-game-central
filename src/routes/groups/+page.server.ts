import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '#lib/server/db';
import { createGroup, joinGroupByCode, listGroupsForUser } from '#lib/server/groups';

const joinSchema = z.object({
	inviteCode: z
		.string()
		.trim()
		.toUpperCase()
		.length(8, 'Invite codes are 8 characters.')
});

const groupSchema = z.object({
	name: z
		.string()
		.trim()
		.min(2, 'Give the group a name (2+ characters).')
		.max(60, 'Keep the group name under 60 characters.')
});

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.supabaseConfigured && !locals.user) {
		redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	}
	if (!locals.user) return { groups: [] };

	return { groups: await listGroupsForUser(getDb(), locals.user.id) };
};

export const actions: Actions = {
	join: async ({ request, locals }) => {
		if (!locals.user) return fail(401, { join: 'Sign in to join a group.' });

		const form = await request.formData();
		const parsed = joinSchema.safeParse({ inviteCode: form.get('inviteCode') });
		if (!parsed.success) return fail(400, { join: parsed.error.issues[0].message });

		try {
			const group = await joinGroupByCode(getDb(), locals.user.id, parsed.data.inviteCode);
			return { joined: group.name };
		} catch (err) {
			return fail(400, { join: (err as Error).message });
		}
	},

	default: async ({ request, locals }) => {
		if (!locals.user) return fail(401, { error: 'Sign in to create a group.' });

		const form = await request.formData();
		const parsed = groupSchema.safeParse({ name: form.get('name') });
		if (!parsed.success) {
			return fail(400, { error: parsed.error.issues[0].message, name: String(form.get('name') ?? '') });
		}

		const group = await createGroup(getDb(), locals.user.id, parsed.data.name);
		return { created: parsed.data.name, inviteCode: group.inviteCode };
	}
};
