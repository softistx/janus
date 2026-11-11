/** The invitee's fields, open to whoever holds the code: `invitationPreview` and `acceptInvitation`. */

import type { AcceptedInvitation } from '@softistx/janus';
import { deviceOf } from '../../device';
import { rethrown } from '../../errors';
import { noStoreOf, sendNoStore } from '../../renewal';
import { secondFactorChallengeOut } from '../../second-factor/shape';
import { requestOf } from '../../surface/request';
import { signedInAnswer } from '../../surface/signed-in';
import { boundedArgs, previewOut } from '../shape';
import type { AcceptedOut, AnyUser, InvitationResolvers } from '../types';
import type { Deps } from './deps';

type Queries = InvitationResolvers['Query'];
type Mutations = InvitationResolvers['Mutation'];

/** `Query.invitationPreview`: what the code names, without spending it. */
export function invitationPreview(deps: Deps): Queries['invitationPreview'] {
	return async (_, { code }, ctx) => {
		boundedArgs({ code });
		const preview = await deps.invitations
			.preview(code)
			.then(undefined, rethrown);
		// The code is a secret: no cache keeps its answer.
		noStoreOf(ctx);
		const organization = await deps.options.describeScope?.(preview.scope, ctx);
		return previewOut(preview, organization?.name ?? null);
	};
}

/**
 * The accept's answer as the union's member. The anonymous answer reveals
 * the invitation's id, scope and role, never who invited, and (for `signIn`)
 * nothing of the user but the address the code was sent to.
 */
function acceptedOut(
	deps: Deps,
	request: Request,
	done: AcceptedInvitation,
): AcceptedOut {
	const { invitation } = done;
	if (done.status === 'signedIn') {
		return {
			status: 'signedIn',
			...signedInAnswer(deps, request, { ...done, user: done.user as AnyUser }),
			invitationId: invitation.id,
			scope: invitation.scope,
			role: invitation.role,
		};
	}
	if (done.status === 'secondFactor') {
		return {
			status: 'secondFactor',
			...secondFactorChallengeOut(done, request),
			invitationId: invitation.id,
			scope: invitation.scope,
		};
	}
	return {
		status: 'signIn',
		invitationId: invitation.id,
		scope: invitation.scope,
		email: invitation.email,
	};
}

/** `Mutation.acceptInvitation`: accepts with the code; a new invitee is signed in. */
export function acceptInvitation(deps: Deps): Mutations['acceptInvitation'] {
	return async (_, { code, password }, ctx) => {
		boundedArgs({ code, password });
		const request = requestOf(ctx, 'invitationResolvers');
		// Every answer is no-store: a session token, a challenge, or the proof of an inbox.
		sendNoStore(request);
		const done = await deps.invitations
			.accept({
				code,
				...(password == null ? {} : { password }),
				...(deps.device === undefined
					? {}
					: { device: deviceOf(request, deps.device) }),
			})
			.then(undefined, rethrown);
		return acceptedOut(deps, request, done);
	};
}
