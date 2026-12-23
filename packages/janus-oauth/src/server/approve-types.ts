/** The types of an approval: who approves and what the approver decided. */

import type { OAuthBound } from '../store/types';
import type { OAuthAuthorizationDetail } from './authorization-details/types';

/** Who approves: a signed-in user, or the `Authenticated` that `authenticate` or `consent` answered. */
export type OAuthApprover =
	| { readonly id: string }
	| {
			readonly via: 'session';
			readonly user: { readonly id: string };
			readonly session: {
				/** The janus session id: the default `sid` of the approval. Optional so a hand-built session still fits. */
				readonly id?: string;
				readonly authenticatedAt: Date;
				readonly userId: string;
			};
	  };

export interface ApproveOptions {
	/**
	 * The scopes the user allows: a non-empty subset of those asked for
	 * (`invalid_scope` for more, or for none: to refuse, `deny`). Default: all of them.
	 */
	readonly scopes?: readonly string[];
	/**
	 * The authorization details (RFC 9396) the user allows: a subset of
	 * `AuthorizationView.authorizationDetails`, element by element (compared
	 * canonically; `invalid_authorization_details` for one that was not asked
	 * for or was changed). Default: all of them. A request needs at least one
	 * scope or detail allowed, so allowing neither is `invalid_scope`.
	 *
	 * The grant's details are replaced by these, as its scopes are: a
	 * consent that leaves out a detail the standing grant holds revokes the
	 * grant's tokens first. The exception is a request that asked for no
	 * details: the standing grant's are then kept and nothing is revoked,
	 * whether this is omitted or `[]`.
	 */
	readonly authorizationDetails?: readonly OAuthAuthorizationDetail[];
	/**
	 * When the user proved who they are, carried to the ID Token's `auth_time`.
	 * Default: `authenticatedAt` of the session, when `approve` is given the
	 * `Authenticated` that `consent()` answered; else none. `null` says it is
	 * unknown: the code and the tokens carry no `auth_time`, and `approve`
	 * refuses a request that sent `max_age` with `OAuthError`
	 * `unmet_authentication_requirements`, leaving it pending.
	 */
	readonly authTime?: Date | null;
	/** Authentication Methods References (RFC 8176) of that authentication, e.g. `['pwd', 'otp']`. */
	readonly amr?: readonly string[];
	/** The Authentication Context Class Reference reached, e.g. a step-up level. */
	readonly acr?: string;
	/**
	 * The janus session the user authenticated in, carried to the ID Token's
	 * `sid` (so Back-Channel Logout can name it). Default: the id of the
	 * session of the `Authenticated` that `consent()` answered; else none.
	 */
	readonly sid?: string;
	/**
	 * The one object the grant acts in — the workspace or account the user
	 * picked at consent — stored on the grant and answered as
	 * `principal.bound`. **The server never enforces it**: the application
	 * checks the user may bind it before approving, and pins each request to
	 * it. Absent, the grant is bound to none.
	 *
	 * A grant is still one per user x client x resource: approving with
	 * another object (or none) than the grant's revokes the grant's tokens
	 * first, as a narrower consent does. A `TypeError` for a bad shape, and on
	 * a store without the `bound` capability (`listBoundGrants`), which would
	 * drop it.
	 */
	readonly bound?: OAuthBound;
}
