/** Deciding a pending authorization request: `approve` and `deny`. */

import { assertFresh } from '@softistx/janus';
import { mintOAuthSecret } from '../secrets';
import type { OAuthBound } from '../store/types';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { boundLister, checkBound } from './bound';
import { codeRecordOf } from './code-record';
import { consentDecision } from './consent-scopes';
import { OAuthError } from './errors';
import { emitOAuthEvent } from './events';
import type { ServerContext } from './options';
import { isPushedId } from './par/request-uri';
import { redirectWith } from './params';
import { reopenGrant } from './reopen-grant';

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

/** The errors an authorization response can carry when the user's request is refused (RFC 6749 §4.1.2.1, OpenID Connect Core §3.1.2.6, RFC 9470 §3). */
export type DenyError =
	| 'access_denied'
	| 'unmet_authentication_requirements'
	| 'login_required'
	| 'consent_required'
	| 'interaction_required'
	| 'temporarily_unavailable';

const DENY_ERRORS: ReadonlySet<string> = new Set<DenyError>([
	'access_denied',
	'unmet_authentication_requirements',
	'login_required',
	'consent_required',
	'interaction_required',
	'temporarily_unavailable',
]);

export interface DenyOptions {
	/**
	 * The `error` the client is redirected with. Default `access_denied`; use
	 * `unmet_authentication_requirements` when the session cannot meet the
	 * `acr_values` or `max_age` the request asked for (RFC 9470).
	 * Any other value is a `TypeError`, and the request stays pending.
	 */
	readonly error?: DenyError;
	/** The `error_description` the client receives. Default: a sentence for the error. */
	readonly description?: string;
}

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
	 * `Authenticated` that `consent()` answered; else none.
	 */
	readonly authTime?: Date;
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

export interface Redirection {
	/** Send the user agent here (302). */
	readonly redirectTo: string;
}

export interface Approved extends Redirection {
	readonly grantId: string;
}

/** With `freshWithin` set, the approver must be the `Authenticated` of a recent sign-in. */
export function assertApproverFresh(
	ctx: ServerContext,
	who: OAuthApprover,
	where: string,
): void {
	if (ctx.freshWithin === undefined) return;
	if (!('via' in who)) {
		throw new TypeError(
			`${where}: freshWithin is set, so pass the Authenticated that consent() or auth.authenticate() answered, not a bare user`,
		);
	}
	assertFresh(who.session, ctx.freshWithin, ctx.clock);
}

/** `amr` is data from the caller: an array of strings, or nothing. */
export function validAmr(amr: unknown): readonly string[] | undefined {
	if (amr === undefined) return undefined;
	if (!Array.isArray(amr) || amr.some((one) => typeof one !== 'string')) {
		throw new TypeError('approve: amr must be an array of strings');
	}
	return amr as readonly string[];
}

export async function approve(
	ctx: ServerContext,
	who: OAuthApprover,
	id: string,
	options: ApproveOptions,
): Promise<Approved> {
	const gone = () =>
		new OAuthError(
			'invalid_request',
			'the authorization request is unknown, already decided, or lapsed',
		);
	const userId = 'via' in who ? who.user.id : who.id;
	const amr = validAmr(options.amr); // before the request is consumed
	const bound = checkBound(options.bound, 'approve');
	if (bound !== undefined) boundLister(ctx, 'approve');
	assertApproverFresh(ctx, who, 'approve');

	if (isPushedId(id)) throw gone();
	const pending = await ctx.store.findAuthorizationRequest(id);
	const now = ctx.clock.now();
	if (pending === null || pending.expiresAt <= now) throw gone();
	const { scopes, authorizationDetails } = consentDecision(pending, options);
	// Only one concurrent caller gets the record: a double-submitted consent decides once.
	const taken = await ctx.store.consumeAuthorizationRequest(id, now);
	if (taken === null) throw gone();

	const grant = await reopenGrant(
		ctx,
		userId,
		taken,
		scopes,
		bound,
		now,
		authorizationDetails,
		(pending.authorizationDetails ?? []).length === 0,
	);
	const code = mintOAuthSecret();
	await ctx.store.insertOAuthCode(
		codeRecordOf(ctx, {
			code,
			taken,
			userId,
			grantId: grant.id,
			scopes,
			authorizationDetails,
			authTime:
				options.authTime ??
				('via' in who ? who.session.authenticatedAt : undefined),
			amr,
			acr: options.acr,
			sid: options.sid ?? ('via' in who ? who.session.id : undefined),
			now,
		}),
	);
	await emitOAuthEvent(ctx, {
		type: 'oauth.grant.created',
		clientId: taken.clientId,
		userId,
		data: {
			grantId: grant.id,
			resource: taken.resource,
			scopes,
			via: 'authorization_code',
		},
	});
	return {
		grantId: grant.id,
		redirectTo: redirectWith(taken.redirectUri, {
			code,
			state: taken.state,
			iss: ctx.issuer,
		}),
	};
}

export async function deny(
	ctx: ServerContext,
	id: string,
	options: DenyOptions = {},
): Promise<Redirection> {
	const error = options.error ?? 'access_denied';
	if (!DENY_ERRORS.has(error)) {
		throw new TypeError(`deny: \`${error}\` is not an authorization error`);
	}
	const taken = isPushedId(id)
		? null
		: await ctx.store.consumeAuthorizationRequest(id, ctx.clock.now());
	if (taken === null) {
		throw new OAuthError(
			'invalid_request',
			'the authorization request is unknown, already decided, or lapsed',
		);
	}
	await emitOAuthEvent(ctx, {
		type: 'oauth.request.denied',
		clientId: taken.clientId,
		data: { resource: taken.resource },
	});
	return {
		redirectTo: redirectWith(taken.redirectUri, {
			error,
			error_description:
				options.description ??
				(error === 'access_denied'
					? 'the user denied the request'
					: `the request was refused: ${error}`),
			state: taken.state,
			iss: ctx.issuer,
		}),
	};
}
