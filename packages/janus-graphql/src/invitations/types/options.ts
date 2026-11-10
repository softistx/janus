/** What `invitationResolvers()` takes. */

import type { Invitation } from '@softistx/janus';
import type { DeviceCookieOptions } from '../../device';
import type { AnyUser, InvitationAuth } from './surface';

/** A GraphQL context as these resolvers read it. */
export interface Context {
	readonly request?: Request;
}

/** The owner-side operations `authorize` is asked about. */
export type InvitationAction = 'issue' | 'resend' | 'revoke' | 'list';

export interface InvitationResolversOptions<
	A extends InvitationAuth = InvitationAuth,
	T extends string = string,
> {
	/** What `janus()` answered; its instance needs `invitations`. */
	readonly auth: A;
	/**
	 * Whether `user` may do `action` in `scope`: **the only guard there is**,
	 * the core authorises nobody. `false` answers `NOT_FOUND`, as `@permission`
	 * does by default, so a scope's existence is not revealed; a thrown
	 * `GraphQLError` is answered as it is (`requireFresh(ctx, '10m')`).
	 */
	readonly authorize: (
		action: InvitationAction,
		subject: { readonly user: AnyUser; readonly scope: string },
		ctx: Context,
	) => boolean | Promise<boolean>;
	/**
	 * Delivers the invitation's code, after `issue` and `resend` (the e-mail's
	 * link). If it throws, the error goes up and the invitation stays pending:
	 * `resendInvitation` sends it again.
	 */
	readonly sendInvitation?: (
		sent: {
			readonly action: 'issue' | 'resend';
			readonly invitation: Invitation;
			readonly code: string;
		},
		ctx: Context,
	) => void | Promise<void>;
	/**
	 * Answer the code in `JanusIssuedInvitation.code` too, for an application
	 * whose inviter copies the link. Off by default: `code` is null. The
	 * response is `no-store` either way.
	 */
	readonly answerCode?: boolean;
	/**
	 * Answer the session token in `InvitationSignedIn.token` instead of setting
	 * the session cookie, for a backend-for-frontend. Off by default.
	 */
	readonly answerToken?: boolean;
	/**
	 * Track the device of the accept's sign-in: `true`, or the device cookie's
	 * attributes. Needs `janus({ devices })`.
	 */
	readonly device?: DeviceCookieOptions | true;
	/** Only a user of this type may issue, resend, revoke and list. */
	readonly inviterType?: T;
}
