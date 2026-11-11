/** Deciding a pending authorization request: `approve` and `deny`. */

import { assertFresh, mintId } from '@softistx/janus';
import { hashOAuthSecret, mintOAuthSecret } from '../secrets';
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
}

export interface Redirection {
	/** Send the user agent here (302). */
	readonly redirectTo: string;
}

export interface Approved extends Redirection {
	readonly grantId: string;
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
	if (ctx.freshWithin !== undefined) {
		if (!('via' in who)) {
			throw new TypeError(
				'approve: freshWithin is set, so pass the Authenticated that consent() or auth.authenticate() answered, not a bare user',
			);
		}
		assertFresh(who.session, ctx.freshWithin, ctx.clock);
	}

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

	// A narrower consent must not leave broader tokens alive: sweep them before the grant re-opens.
	const existing = await ctx.store.findUserGrant(
		userId,
		taken.clientId,
		taken.resource,
	);
	if (existing?.scopes.some((s) => !scopes.includes(s))) {
		await ctx.store.revokeGrant(existing.id, now);
	}
	const grant = await ctx.store.upsertGrant({
		id: mintId(),
		userId,
		clientId: taken.clientId,
		resource: taken.resource,
		scopes,
		createdAt: now,
		updatedAt: now,
		revokedAt: null,
	});
	const authTime =
		options.authTime ??
		('via' in who ? who.session.authenticatedAt : undefined);
	const code = mintOAuthSecret();
	await ctx.store.insertOAuthCode({
		codeHash: hashOAuthSecret(code),
		clientId: taken.clientId,
		userId,
		grantId: grant.id,
		redirectUri: taken.redirectUri,
		resource: taken.resource,
		scopes,
		...(taken.nonce === undefined ? {} : { nonce: taken.nonce }),
		...(authTime === undefined
			? {}
			: { authTime: new Date(authTime.getTime()) }),
		...(options.amr === undefined ? {} : { amr: [...options.amr] }),
		...(options.acr === undefined ? {} : { acr: options.acr }),
		codeChallenge: taken.codeChallenge,
		codeChallengeMethod: 'S256',
		createdAt: now,
		expiresAt: new Date(now.getTime() + ctx.codeMs),
		consumedAt: null,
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
