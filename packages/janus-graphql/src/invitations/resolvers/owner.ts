/** The owner-side fields: `invitations`, `issueInvitation`, `resendInvitation`, `revokeInvitation`. */

import { rethrown } from '../../errors';
import { sendNoStore } from '../../renewal';
import { requestOf } from '../../surface/request';
import { invitationOut, limitOf, pageOut, statusOf } from '../shape';
import type { Context, InvitationResolvers, IssuedOut } from '../types';
import { type Deps, owner } from './deps';

type Queries = InvitationResolvers['Query'];
type Mutations = InvitationResolvers['Mutation'];

/** `Query.invitations`: one scope's invitations, oldest first. */
export function invitations(deps: Deps): Queries['invitations'] {
	return async (_, { scope, status, limit, after }, ctx) => {
		await owner(deps, 'list', scope, ctx);
		const page = await deps.invitations
			.list(scope, {
				...statusOf(status),
				...limitOf(limit),
				...(after == null ? {} : { after }),
			})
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
	sendNoStore(requestOf(ctx, 'invitationResolvers'));
	return {
		invitation: invitationOut(done.invitation),
		code: deps.answerCode ? done.code : null,
	};
}

/** `Mutation.issueInvitation`: invites an address; the inviter is the request's user. */
export function issueInvitation(deps: Deps): Mutations['issueInvitation'] {
	return async (_, args, ctx) => {
		const user = await owner(deps, 'issue', args.scope, ctx);
		const done = await deps.invitations
			.issue({ ...args, invitedBy: user })
			.then(undefined, rethrown);
		return delivered(deps, 'issue', done, ctx);
	};
}

/** `Mutation.resendInvitation`: a new code and lifetime for a pending invitation. */
export function resendInvitation(deps: Deps): Mutations['resendInvitation'] {
	return async (_, { scope, id }, ctx) => {
		await owner(deps, 'resend', scope, ctx);
		const done = await deps.invitations
			.resend({ id, scope })
			.then(undefined, rethrown);
		return delivered(deps, 'resend', done, ctx);
	};
}

/** `Mutation.revokeInvitation`: takes a pending invitation back. */
export function revokeInvitation(deps: Deps): Mutations['revokeInvitation'] {
	return async (_, { scope, id }, ctx) => {
		await owner(deps, 'revoke', scope, ctx);
		const revoked = await deps.invitations
			.revoke({ id, scope })
			.then(undefined, rethrown);
		return invitationOut(revoked);
	};
}
