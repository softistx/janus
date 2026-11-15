/**
 * What `invitationResolvers()` takes. The hooks (`authorize`, `sendInvitation`,
 * `describeScope`) are methods so that `ctx` may be typed as the application's
 * context (`YogaInitialContext & JanusContext<typeof auth, typeof access>`),
 * which `can(ctx, …)` reads: the resolvers hand on the context Yoga gave them.
 */

import type { Invitation, InvitationStatus } from '@softistx/janus';
import type { DeviceCookieOptions } from '../../device';
import type { AnyUser, InvitationAuth } from './surface';

/** A GraphQL context as these resolvers read it. */
export interface Context {
	readonly request?: Request;
}

/** The owner-side operations `authorize` is asked about. */
export type InvitationAction = 'issue' | 'resend' | 'revoke' | 'list';

/** What `authorize` is asked about, beside the user and the scope. */
export interface InvitationSubject {
	readonly user: AnyUser;
	readonly scope: string;
	/** `issue`: what the mutation asked for (`locale` is absent when not given). */
	readonly input?: {
		readonly scope: string;
		readonly email: string;
		readonly name: string;
		readonly role: string;
		readonly locale?: string | null;
		/** The opaque reference asked for, absent when not given. */
		readonly ref?: string | null;
		/** The user type asked for, absent when not given. */
		readonly type?: string | null;
	};
	/** `resend` and `revoke`: the stored invitation, read before authorizing. */
	readonly invitation?: Invitation;
	/** `list`: the arguments the query gave (`status`, `role`, `ref`, `lapsed`, `order`, `limit`, `after`), only those present. */
	readonly page?: {
		readonly status?: InvitationStatus;
		readonly role?: string;
		readonly ref?: string;
		readonly lapsed?: 'exclude' | 'only';
		readonly order?: 'asc' | 'desc';
		readonly limit?: number;
		readonly after?: string;
	};
}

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
	 * `subject` also says what the call is about: `input` for `issue`,
	 * `invitation` for `resend` and `revoke` (an id that names no invitation in
	 * the scope is `NOT_FOUND` whatever `authorize` answers: it is still asked,
	 * without `invitation`, and only a thrown `GraphQLError` gets through),
	 * `page` for `list` (a malformed `status` or `limit` is `BAD_USER_INPUT`,
	 * with the argument in `extensions.field`, before `authorize` is asked).
	 */
	authorize(
		action: InvitationAction,
		subject: InvitationSubject,
		ctx: Context,
	): boolean | Promise<boolean>;
	/**
	 * Delivers the invitation's code, after `issue` and `resend` (the e-mail's
	 * link). If it throws, the error goes up and the invitation stays pending:
	 * `resendInvitation` sends it again.
	 */
	sendInvitation?(
		sent: {
			readonly action: 'issue' | 'resend';
			readonly invitation: Invitation;
			readonly code: string;
		},
		ctx: Context,
	): void | Promise<void>;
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
	/**
	 * Names the organization (school, clinic, workspace) a scope stands for,
	 * so the accept page can say which one the invitee joins:
	 * `JanusInvitationPreview.organization` answers its `name`, or `null` when
	 * it answers `null` or is not given. A throw or rejection fails the preview
	 * (it propagates): return `null` to leave the name out. Called by `invitationPreview` with the
	 * invitation's scope, for whoever holds the code, so answer a display name
	 * only. Your data stays yours: nothing is stored.
	 */
	describeScope?(
		scope: string,
		ctx: Context,
	):
		| { readonly name: string }
		| null
		| Promise<{ readonly name: string } | null>;
	/** Only a user of this type may issue, resend, revoke and list. */
	readonly inviterType?: T;
}
