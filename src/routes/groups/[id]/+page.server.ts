import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '#lib/server/db';
import {
	acceptMembership,
	getGroupForUser,
	inviteMemberByEmail,
	leaveGroup,
	listInvites,
	listMembers
} from '#lib/server/groups';

const emailSchema = z.object({
	email: z.string().trim().toLowerCase().email('Enter a valid email address.')
});

export const load: PageServerLoad = async ({ params, locals, url }) => {
	if (locals.supabaseConfigured && !locals.user) {
		redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	}
	if (!locals.user) error(404, 'Group not found.');

	const db = getDb();
	const membership = await getGroupForUser(db, locals.user.id, params.id);
	if (!membership) error(404, 'Group not found.');

	const isOwner = membership.ownerId === locals.user.id;
	return {
		group: membership,
		isOwner,
		members: await listMembers(db, membership.groupId),
		invites: isOwner ? await listInvites(db, membership.groupId) : []
	};
};

export const actions: Actions = {
	invite: async ({ request, params, locals }) => {
		if (!locals.user) return fail(401, { invite: 'Sign in to invite members.' });
		const form = await request.formData();
		const parsed = emailSchema.safeParse({ email: form.get('email') });
		if (!parsed.success) return fail(400, { invite: parsed.error.issues[0].message });

		try {
			const { knownUser } = await inviteMemberByEmail(getDb(), locals.user.id, params.id, parsed.data.email);
			return {
				inviteSuccess: knownUser
					? `Invited ${parsed.data.email}. They will see the group with an Accept prompt.`
					: `Recorded an invite for ${parsed.data.email}. They can join with the invite code.`
			};
		} catch (err) {
			return fail(400, { invite: (err as Error).message });
		}
	},

	accept: async ({ params, locals }) => {
		if (!locals.user) return fail(401, { accept: 'Sign in to accept the invitation.' });
		try {
			await acceptMembership(getDb(), locals.user.id, params.id);
			return { acceptSuccess: 'You are now a member of this group.' };
		} catch (err) {
			return fail(400, { accept: (err as Error).message });
		}
	},

	leave: async ({ params, locals }) => {
		if (!locals.user) return fail(401, { leave: 'Sign in to leave the group.' });
		try {
			await leaveGroup(getDb(), locals.user.id, params.id);
			redirect(303, '/groups');
		} catch (err) {
			return fail(400, { leave: (err as Error).message });
		}
	}
};
