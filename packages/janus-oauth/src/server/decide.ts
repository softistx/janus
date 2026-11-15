/** Deciding a pending authorization request: `approve` and `deny`. */

import { assertFresh, mintId } from '@softistx/janus';
import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
import type {
	OAuthAuthorizationRequestRecord,
	OAuthBound,
	OAuthCodeRecord,
} from '../store/types';
import { boundLister, checkBound, sameBound } from './bound';
import { OAuthError } from './errors';
import type { ServerContext } from './options';
import { redirectWith } from './params';

/** Who approves: a signed-in user, or the `Authenticated` that `authenticate` or `consent` answered. */
export type OAuthApprover =
	| { readonly id: string }
	| {
			readonly via: 'session';
			readonly user: { readonly id: string };
			readonly session: {
				readonly authenticatedAt: Date;
				readonly userId: string;
			};
	  };

export interface ApproveOptions {
	/** The scopes the user allows: a subset of those asked for. Default: all of them. */
	readonly scopes?: readonly string[];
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

/** The authorization code record `approve` stores: the request's binding plus what the user proved. */
function codeRecordOf(
	ctx: ServerContext,
	input: {
		readonly code: string;
		readonly taken: OAuthAuthorizationRequestRecord;
		readonly userId: string;
		readonly grantId: string;
		readonly scopes: readonly string[];
		readonly authTime: Date | undefined;
		readonly amr: readonly string[] | undefined;
		readonly acr: string | undefined;
		readonly now: Date;
	},
): OAuthCodeRecord {
	const { taken, authTime, amr, acr, now } = input;
	return {
		codeHash: hashOAuthSecret(input.code),
		clientId: taken.clientId,
		userId: input.userId,
		grantId: input.grantId,
		redirectUri: taken.redirectUri,
		resource: taken.resource,
		scopes: [...input.scopes],
		...(taken.nonce === undefined ? {} : { nonce: taken.nonce }),
		...(authTime === undefined
			? {}
			: { authTime: new Date(authTime.getTime()) }),
		...(amr === undefined ? {} : { amr: [...amr] }),
		...(acr === undefined ? {} : { acr }),
		codeChallenge: taken.codeChallenge,
		codeChallengeMethod: 'S256',
		createdAt: now,
		expiresAt: new Date(now.getTime() + ctx.codeMs),
		consumedAt: null,
	};
}

/**
 * A narrower consent, or one bound to another object, must not leave the
 * earlier tokens alive: sweep them, then re-open the grant.
 */
export async function reopenGrant(
	ctx: ServerContext,
	userId: string,
	taken: { readonly clientId: string; readonly resource: string },
	scopes: readonly string[],
	bound: OAuthBound | undefined,
	now: Date,
) {
	const existing = await ctx.store.findUserGrant(
		userId,
		taken.clientId,
		taken.resource,
	);
	if (
		existing !== null &&
		(existing.scopes.some((s) => !scopes.includes(s)) ||
			!sameBound(existing.bound, bound))
	) {
		await ctx.store.revokeGrant(existing.id, now);
	}
	return ctx.store.upsertGrant({
		id: mintId(),
		userId,
		clientId: taken.clientId,
		resource: taken.resource,
		scopes: [...scopes],
		createdAt: now,
		updatedAt: now,
		revokedAt: null,
		...(bound === undefined ? {} : { bound }),
	});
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

	const pending = await ctx.store.findAuthorizationRequest(id);
	const now = ctx.clock.now();
	if (pending === null || pending.expiresAt <= now) throw gone();
	const scopes = [...new Set(options.scopes ?? pending.scopes)].sort();
	const extra = scopes.find((scope) => !pending.scopes.includes(scope));
	if (extra !== undefined) {
		throw new OAuthError(
			'invalid_scope',
			'a scope was not asked for: a user may allow fewer scopes, never more',
		);
	}
	// Only one concurrent caller gets the record: a double-submitted consent decides once.
	const taken = await ctx.store.consumeAuthorizationRequest(id, now);
	if (taken === null) throw gone();

	const grant = await reopenGrant(ctx, userId, taken, scopes, bound, now);
	const code = mintOAuthSecret();
	await ctx.store.insertOAuthCode(
		codeRecordOf(ctx, {
			code,
			taken,
			userId,
			grantId: grant.id,
			scopes,
			authTime:
				options.authTime ??
				('via' in who ? who.session.authenticatedAt : undefined),
			amr,
			acr: options.acr,
			now,
		}),
	);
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
): Promise<Redirection> {
	const taken = await ctx.store.consumeAuthorizationRequest(
		id,
		ctx.clock.now(),
	);
	if (taken === null) {
		throw new OAuthError(
			'invalid_request',
			'the authorization request is unknown, already decided, or lapsed',
		);
	}
	return {
		redirectTo: redirectWith(taken.redirectUri, {
			error: 'access_denied',
			error_description: 'the user denied the request',
			state: taken.state,
			iss: ctx.issuer,
		}),
	};
}
