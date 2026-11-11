/** The owner-side fields: `invitations`, `issueInvitation`, `resendInvitation`, `revokeInvitation`. */

import { rethrown } from '../../errors';
import { noStoreOf } from '../../renewal';
import { invitationOut, limitOf, pageOut, statusOf } from '../shape';
import type { Context, InvitationResolvers, IssuedOut } from '../types';
import { type Deps, owner, stored } from './deps';

type Queries = InvitationResolvers['Query'];
type Mutations = InvitationResolvers['Mutation'];

/** `Query.invitations`: one scope's invitations, oldest first. */
export function invitations(deps: Deps): Queries['invitations'] {
	return async (_, { scope, status, limit, after }, ctx) => {
		const asked = {
			...statusOf(status),
			...limitOf(limit),
			...(after == null ? {} : { after }),
		};
		await owner(deps, 'list', scope, ctx, { page: asked });
		const page = await deps.invitations
			.list(scope, asked)
			.then(undefined, rethrown);
		return pageOut(page);
	};
}

/**
 * What `issue` and `resend` share once the core answered: the delivery hook,
 * then the response marked `no-store` (the code is a secret), and the code
 * only with `answerCode`.
 */
async function delivered(
	deps: Deps,
	action: 'issue' | 'resend',
	done: {
		readonly invitation: Parameters<typeof invitationOut>[0];
		readonly code: string;
	},
	ctx: Context,
): Promise<IssuedOut> {
	await deps.options.sendInvitation?.(
		{ action, invitation: done.invitation, code: done.code },
		ctx,
	);
	noStoreOf(ctx);
	return {
		invitation: invitationOut(done.invitation),
		code: deps.answerCode ? done.code : null,
	};
}

/** `Mutation.issueInvitation`: invites an address; the inviter is the request's user. */
export function issueInvitation(deps: Deps): Mutations['issueInvitation'] {
	return async (_, args, ctx) => {
		const input = {
			scope: args.scope,
			email: args.email,
			name: args.name,
			role: args.role,
			...(args.locale === undefined ? {} : { locale: args.locale }),
		};
		const user = await owner(deps, 'issue', args.scope, ctx, { input });
		const done = await deps.invitations
			.issue({ ...args, invitedBy: user })
			.then(undefined, rethrown);
		return delivered(deps, 'issue', done, ctx);
	};
}

/** `Mutation.resendInvitation`: a new code and lifetime for a pending invitation. */
export function resendInvitation(deps: Deps): Mutations['resendInvitation'] {
	return async (_, { scope, id }, ctx) => {
		const user = await owner(deps, 'resend', scope, ctx, async () => ({
			invitation: await stored(deps, scope, id),
		}));
		const done = await deps.invitations
			.resend({ id, scope, by: user.id })
			.then(undefined, rethrown);
		return delivered(deps, 'resend', done, ctx);
	};
}

/** `Mutation.revokeInvitation`: takes a pending invitation back. */
export function revokeInvitation(deps: Deps): Mutations['revokeInvitation'] {
	return async (_, { scope, id }, ctx) => {
		const user = await owner(deps, 'revoke', scope, ctx, async () => ({
			invitation: await stored(deps, scope, id),
		}));
		const revoked = await deps.invitations
			.revoke({ id, scope, by: user.id })
			.then(undefined, rethrown);
		return invitationOut(revoked);
	};
}
