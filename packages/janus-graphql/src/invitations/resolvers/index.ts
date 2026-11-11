/**
 * The resolvers of the invitation SDL: two `Query` fields, four `Mutation`
 * fields, the page's lazy `totalCount` and the accept union's `__resolveType`. A new invitee's sign-in sets
 * the session cookie (and the device cookie) through `useJanus()`'s
 * `onResponse`, as a renewed session is.
 */

import type { Auth, UserOfAuth } from '../../types';
import type {
	AnyUser,
	InvitationAuth,
	InvitationResolvers,
	InvitationResolversOptions,
} from '../types';
import { acceptInvitation, invitationPreview } from './anonymous';
import { depsOf } from './deps';
import {
	invitations,
	issueInvitation,
	resendInvitation,
	revokeInvitation,
	totalCount,
} from './owner';

/**
 * The resolvers of the invitation SDL. A refusal of the core —
 * `INVITATION_INVALID` (`field`), `INVITATION_LIMIT` (`maxActive`),
 * `INVITATION_NOT_PENDING`, `INVITATION_REFUSED`, `PASSWORD_REQUIRED`… — is rethrown as its
 * `GraphQLError`, so `janusMaskError()` answers its code and status. Needs
 * `useJanus()` for the directives and for the cookies of an accept. Throws a
 * `TypeError` at wiring when `auth` has no `invitations`, `authorize` is
 * missing, or neither `sendInvitation` nor `answerCode` says where the code
 * goes.
 *
 * **`authorize` is the only guard**, and `invitationPreview` and
 * `acceptInvitation` are open to whoever holds a code: throttle them.
 *
 * ```ts
 * const resolvers = mergeResolvers([
 *   invitationResolvers({
 *     auth,
 *     authorize: (action, { user, scope }, ctx) => can(ctx, 'invite', { type: 'organization', id: scope }),
 *     sendInvitation: ({ invitation, code }) => mailer.sendInvitation(invitation, code),
 *   }),
 *   mine,
 * ]);
 * ```
 *
 * `Query` and `Mutation` are keys of the map: merge it with yours rather than
 * spreading over them.
 */
export function invitationResolvers<
	A extends InvitationAuth & Auth<AnyUser>,
	const T extends UserOfAuth<A>['type'] = never,
>(options: InvitationResolversOptions<A, T>): InvitationResolvers {
	const deps = depsOf(options);
	return {
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Query: {
			invitations: invitations(deps),
			invitationPreview: invitationPreview(deps),
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		Mutation: {
			issueInvitation: issueInvitation(deps),
			resendInvitation: resendInvitation(deps),
			revokeInvitation: revokeInvitation(deps),
			acceptInvitation: acceptInvitation(deps),
		},
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		JanusInvitationPage: { totalCount: totalCount(deps) },
		// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
		InvitationAcceptResult: {
			__resolveType: (result) =>
				result.status === 'signedIn'
					? 'InvitationSignedIn'
					: result.status === 'secondFactor'
						? 'InvitationSecondFactor'
						: 'InvitationSignIn',
		},
	};
}
