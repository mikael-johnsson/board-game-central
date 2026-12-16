import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '#lib/server/db';
import {
	acceptMembership,
	getGroupForUser,
	GroupInviteError,
	inviteMemberByEmail,
	leaveGroup,
	listInvites,
	listMembers,
	removeMember,
	revokeInvite
} from '#lib/server/groups';
import { createPlay, listPlays, PlayError, playInput, validatePlayResults, type PlayFormValues } from '#lib/server/plays';
import { listGroupStandings, type StandingRow } from '#lib/server/standings';
import { getAdminSupabase } from '#lib/supabase/admin';

const emailSchema = z.object({ email: z.string().trim().toLowerCase().max(254).email('Enter a valid email address.') });
const inviteIdSchema = z.object({ inviteId: z.uuid('That invitation could not be found.') });
const memberIdSchema = z.object({ memberId: z.uuid('That member could not be found.') });

export const load: PageServerLoad = async ({ params, locals, url }) => {
	if (locals.supabaseConfigured && !locals.user) {
		redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
	}
	if (!locals.user) error(404, 'Group not found.');

	const db = getDb();
	const membership = await getGroupForUser(db, locals.user.id, params.id);
	if (!membership) error(404, 'Group not found.');

	const isOwner = membership.ownerId === locals.user.id;
	const active = membership.status === 'active';
	let plays: Awaited<ReturnType<typeof listPlays>> = [];
	let playsError = false;
	let standings: StandingRow[] = [];
	let standingsError = false;
	if (active) {
		try {
			plays = await listPlays(db, locals.user.id, membership.groupId);
		} catch (err) {
			console.error('[plays] history failed:', (err as Error).message);
			playsError = true;
		}
		try {
			standings = await listGroupStandings(db, locals.user.id, membership.groupId);
		} catch (err) {
			console.error('[standings] load failed:', (err as Error).message);
			standingsError = true;
		}
	}
	const [games, members] = await Promise.all([
		active ? db.query.games.findMany({ columns: { id: true, name: true }, orderBy: (game, { asc }) => asc(game.name) }).catch((err: Error) => {
			console.error('[plays] games failed:', err.message);
			return [];
		}) : [],
		active ? listMembers(db, membership.groupId) : []
	]);
	return {
		group: membership,
		isOwner,
		members,
		games,
		plays,
		playsError,
		standings,
		standingsError,
		invites: isOwner ? await listInvites(db, locals.user.id, membership.groupId) : []
	};
};

export const actions: Actions = {
	logPlay: async ({ request, params, locals }) => {
		if (!locals.user) return fail(401, { play: 'Sign in to log a play.' });
		const form = await request.formData();
		const participantIds = form.getAll('participantId').map(String);
		const raw: PlayFormValues = {
			gameId: String(form.get('gameId') ?? ''),
			playedAt: String(form.get('playedAt') ?? ''),
			notes: String(form.get('notes') ?? ''),
			results: participantIds.map((userId) => ({
				userId,
				placement: String(form.get(`placement-${userId}`) ?? ''),
				score: String(form.get(`score-${userId}`) ?? '')
			}))
		};
		const parsed = playInput.safeParse(raw);
		const issue = parsed.success ? validatePlayResults(parsed.data.results)[0] : parsed.error.issues[0];
		if (!parsed.success || issue) return fail(400, { play: issue?.message ?? 'Check the play details.', playValues: raw });
		try {
			await createPlay(getDb(), locals.user.id, params.id, parsed.data);
			return { playSuccess: 'Play saved.' };
		} catch (err) {
			if (err instanceof PlayError) {
				const status = err.code === 'forbidden' ? 403 : err.code === 'group_not_found' ? 404 : err.code === 'invalid' ? 400 : 503;
				return fail(status, { play: err.message, playValues: raw });
			}
			console.error('[plays] logPlay failed:', (err as Error).message);
			return fail(503, { play: 'Could not save this play right now. Your entries are still here; try again.', playValues: raw });
		}
	},

	invite: async ({ request, params, locals, url }) => {
		if (!locals.user) return fail(401, { invite: 'Sign in to invite members.', inviteEmail: '' });
		const form = await request.formData();
		const raw = String(form.get('email') ?? '');
		const parsed = emailSchema.safeParse({ email: raw });
		if (!parsed.success) return fail(400, { invite: parsed.error.issues[0].message, inviteEmail: raw });

		try {
			const { knownUser } = await inviteMemberByEmail(
				getDb(), getAdminSupabase(), locals.user.id, params.id, parsed.data.email, url.origin
			);
			return {
				inviteSuccess: knownUser
					? `Invitation email sent to ${parsed.data.email}. They can sign in and accept it from Groups.`
					: `Invitation email sent to ${parsed.data.email}. After signing in, they can accept it from Groups.`
			};
		} catch (err) {
			if (err instanceof GroupInviteError) return fail(err.code === 'owner_required' ? 403 : 400, { invite: err.message, inviteEmail: raw });
			console.error('[groups] invite failed:', (err as Error).message);
			return fail(503, { invite: 'Could not send the invitation right now. Try again or share the invite code.', inviteEmail: raw });
		}
	},

	accept: async ({ params, locals }) => {
		if (!locals.user) return fail(401, { accept: 'Sign in to accept the invitation.' });
		try {
			const group = await acceptMembership(getDb(), locals.user.id, params.id);
			return { acceptSuccess: `You are now a member of ${group.name}.` };
		} catch (err) {
			return fail(400, { accept: (err as Error).message });
		}
	},

	revoke: async ({ request, params, locals }) => {
		if (!locals.user) return fail(401, { inviteAction: 'Sign in to manage invitations.' });
		const parsed = inviteIdSchema.safeParse({ inviteId: (await request.formData()).get('inviteId') });
		if (!parsed.success) return fail(400, { inviteAction: parsed.error.issues[0].message });
		try {
			const status = await revokeInvite(getDb(), locals.user.id, params.id, parsed.data.inviteId);
			if (status === 'not_found') return fail(404, { inviteAction: 'That pending invitation is no longer available.' });
			return { inviteActionSuccess: 'Invitation revoked.' };
		} catch (err) {
			console.error('[groups] revoke failed:', (err as Error).message);
			return fail(503, { inviteAction: 'Could not revoke that invitation right now. Try again.' });
		}
	},

	removeMember: async ({ request, params, locals }) => {
		if (!locals.user) return fail(401, { inviteAction: 'Sign in to manage members.' });
		const parsed = memberIdSchema.safeParse({ memberId: (await request.formData()).get('memberId') });
		if (!parsed.success) return fail(400, { inviteAction: parsed.error.issues[0].message });
		try {
			const status = await removeMember(getDb(), locals.user.id, params.id, parsed.data.memberId);
			if (status === 'not_found') return fail(404, { inviteAction: 'That member could not be removed.' });
			return { inviteActionSuccess: 'Member removed.' };
		} catch (err) {
			console.error('[groups] remove failed:', (err as Error).message);
			return fail(503, { inviteAction: 'Could not remove that member right now. Try again.' });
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
