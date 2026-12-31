/** What the OAuth server reports: `createOAuthServer({ events })`. */

import { mintId } from '@softistx/janus';
import type { ServerContext } from './options';

/**
 * What happened, once it is written:
 *
 * - `oauth.grant.created` — by `approve` and `approveDevice`: the user allowed
 *   a client (a first consent, or a new one over a standing grant). `data`:
 *   `grantId`, `resource`, `scopes`, `via` (`'authorization_code'` or `'device'`);
 * - `oauth.grant.revoked` — by `grants.revoke` (`reason: 'user'`),
 *   `grants.revokeAll` (`'user.all'`, one event, `count`), `grants.revokeAllBound`
 *   (`'user.bound'`, one per grant), `grants.revokeForClient` (`'client'`, one
 *   event, `count`), the revocation endpoint for a refresh token whose chain
 *   left the grant without a token, or that has no chain (`'token'`),
 *   `grants.undoApproval` (`'approval.undone'`) and `approveDevice` refused as
 *   raced after its device was served (`'approval.raced'`).
 *   `data`: `reason`, and `grantId` or `count`;
 * - `oauth.chain.revoked` — by the revocation endpoint for a refresh token
 *   when the grant stands: the tokens of that sign-in are closed, the others
 *   stay. `data`: `grantId`, `accessTokens`, `refreshTokens` (how many the
 *   sweep closed, the presented token not among them);
 * - `oauth.grant.restored` — by `grants.undoApproval`: the grant holds again
 *   what it held before the approval. `data`: `grantId`, `resource`,
 *   `scopes`, `reason` (`'approval.undone'`);
 * - `oauth.session.revoked` — by `revokeSession`: a session ended and what was
 *   issued under it went with it. No `userId`, no `clientId`: a `sid` may span
 *   clients. `data`: `sid`, `accessTokens`, `refreshTokens`, `codes`,
 *   `deviceAuthorizations` (how many each step ended);
 * - `oauth.request.denied` — by `deny`: the user refused an authorization
 *   request. `data`: `resource`;
 * - `oauth.refresh.reused` — a spent refresh token was shown again: the grant
 *   is revoked (RFC 9700 §4.14). `data`: `grantId`. When the token's session
 *   was already ended by `revokeSession`, the grant is left alone and `data`
 *   also holds `sessionEnded: true`. When `lifetimes.refreshReuseGrace` covered
 *   the reuse, a new pair was issued, the grant stands and `data` also holds
 *   `tolerated: true`;
 * - `oauth.client.loginFailed` — a client failed to authenticate with its
 *   credentials (`clientId` is the one it presented). `data`: `reason`
 *   (`'unknown_client'`, `'wrong_secret'` or `'secret_missing'`);
 * - `oauth.device.decided` — by `approveDevice` and `denyDevice`. `data`:
 *   `decision` (`'approved'` or `'denied'`), and `grantId` when approved;
 * - `oauth.token.exchanged` — by the token exchange grant (RFC 8693), once the
 *   new token is stored. `userId` is the subject's. `data`: `grantId`,
 *   `resource`, `mode` (`'delegation'` or `'impersonation'`), `scopes`;
 * - `oauth.token.issued` — by the `client_credentials` grant (RFC 6749 §4.4),
 *   once the client-only token is stored. It has **no `userId`**: the token
 *   has no user. `data`: `grantId`, `resource`, `scopes`;
 * - `oauth.client.registered` — by `createClient` and dynamic registration.
 *   `data`: `via` (`'createClient'` or `'dynamic'`), `name`.
 */
export type OAuthEventType =
	| 'oauth.grant.created'
	| 'oauth.grant.revoked'
	| 'oauth.chain.revoked'
	| 'oauth.grant.restored'
	| 'oauth.session.revoked'
	| 'oauth.request.denied'
	| 'oauth.refresh.reused'
	| 'oauth.client.loginFailed'
	| 'oauth.device.decided'
	| 'oauth.token.exchanged'
	| 'oauth.token.issued'
	| 'oauth.client.registered';

/**
 * An OAuth event: **ids, codes and names, never a token, a secret, a signing
 * key or an IP address.**
 */
export interface OAuthEvent {
	/** A UUIDv7 minted for this event: the key to deliver it once. */
	readonly id: string;
	readonly type: OAuthEventType;
	/** When it happened, on the server's clock, not when the listener ran. */
	readonly occurredAt: Date;
	/** The issuer of the server that emitted it: one listener serves several issuers. */
	readonly issuer: string;
	readonly clientId?: string;
	readonly userId?: string;
	/** What is specific to the type: see `OAuthEventType`. */
	readonly data: Readonly<Record<string, unknown>>;
}

/**
 * Called once per event, **after** the write landed and before the flow
 * answers, and awaited. A listener that throws or rejects fails nothing: the
 * flow answers as it would have, and the failure is an `OAUTH_EVENT_FAILED`
 * process warning naming the event.
 */
export type OAuthEventListener = (event: OAuthEvent) => void | Promise<void>;

/** One listener, or several (called in order, one after the other). */
export type OAuthEvents = OAuthEventListener | readonly OAuthEventListener[];

/** The listeners given to `createOAuthServer`: a wiring refusal is a `TypeError`. */
export function resolveOAuthEvents(
	events: unknown,
): readonly OAuthEventListener[] {
	if (events === undefined) return [];
	const list = Array.isArray(events) ? events : [events];
	if (list.some((one) => typeof one !== 'function')) {
		throw new TypeError(
			'createOAuthServer: events must be a function that takes an OAuth event, or an array of them',
		);
	}
	return list as OAuthEventListener[];
}

export interface OAuthEventInput {
	readonly type: OAuthEventType;
	readonly clientId?: string;
	readonly userId?: string;
	readonly data?: Readonly<Record<string, unknown>>;
}

/** Hands one event to the listeners after the write it reports; never throws. */
export async function emitOAuthEvent(
	ctx: Pick<ServerContext, 'events' | 'issuer' | 'clock'>,
	input: OAuthEventInput,
): Promise<void> {
	if (ctx.events.length === 0) return;
	const occurredAt = ctx.clock.now();
	const event: OAuthEvent = Object.freeze({
		id: mintId(occurredAt.getTime()),
		type: input.type,
		occurredAt: new Date(occurredAt.getTime()),
		issuer: ctx.issuer,
		...(input.clientId === undefined ? {} : { clientId: input.clientId }),
		...(input.userId === undefined ? {} : { userId: input.userId }),
		data: Object.freeze({ ...input.data }),
	});
	for (const listener of ctx.events) {
		try {
			await listener(event);
		} catch (failure) {
			process.emitWarning(
				`janus-oauth: the events listener failed on ${event.type} ${event.id}: ${failure instanceof Error ? failure.name : typeof failure}`,
				{ code: 'OAUTH_EVENT_FAILED' },
			);
		}
	}
}
