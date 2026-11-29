/**
 * What a connection's ID token must prove, on top of oauth4webapi.
 *
 * **oauth4webapi 3.8.8 checks** (in `processAuthorizationCodeResponse`):
 * `iss` equals the discovered issuer; `aud` holds the client id; `azp` equals
 * the client id when `aud` has several members (and is then required);
 * `exp` is not past `now - tolerance`; `nbf` is not after `now + tolerance`;
 * `iat`, `sub`, `exp`, `aud`, `iss` and `nonce` are present; the nonce
 * matches; the `alg` is the client's `id_token_signed_response_alg`, else one
 * of the metadata's list, else `RS256`. Its signature step
 * (`validateApplicationLevelSignature`) refuses `HS*` and an unknown `alg`,
 * reads only keys of the issuer's JWKS, takes only an Ed25519 key for `EdDSA`,
 * and refuses an RSA key under 2048 bits.
 *
 * **This module adds**: the `alg` is one of the connection's accepted list
 * *before* any key is fetched, so the metadata cannot widen it: the pinned
 * algorithm, else the intersection of `RS256`, `PS256`, `ES256` and `EdDSA`
 * with what the metadata lists (`RS256` when it lists none); `iss` equals the
 * connection's issuer byte for byte; `azp`, when present, equals the client id
 * even with one audience; `iat` is at most 30 s in the future (the one clock
 * tolerance, shared with `exp` and `nbf`); `sub` is a non-empty string of 255
 * characters or fewer; `at_hash`, when present, matches the access token; and
 * a connection's fixed step-up is held by the token's `acr` and `auth_time`.
 * No claim is trusted before the signature holds: the checks run in that order.
 *
 * Every refusal is `PROVIDER_ERROR` with reason `refused`, its `cause`
 * naming the check (`{ check: 'iat' }`) and never a token, a claim or a key.
 * Two exceptions: an unmet step-up is `SOCIAL_STEP_UP_UNMET`, and a failure to
 * fetch the keys is `PROVIDER_ERROR` with reason `unreachable`.
 */

import { SocialError } from '@softistx/janus';
import type * as oauth from 'oauth4webapi';
import { providerError } from '../failure';
import { type FixedStepUp, holdsStepUp } from '../step-up';
import { atHashMatches } from './at-hash';
import { CONNECTION_ALGORITHMS, type ConnectionAlgorithm } from './types';

/** Seconds of clock skew allowed on `exp`, `nbf` and `iat`: fixed, not a setting. */
export const CLOCK_TOLERANCE = 30;
/** The algorithms a connection that pins none accepts. */
export const DEFAULT_ALGORITHMS: readonly ConnectionAlgorithm[] = [
	'RS256',
	'PS256',
	'ES256',
	'EdDSA',
];

const MAX_SUB = 255;

/** What the checks need to know about the connection. */
export interface IdTokenPolicy {
	readonly issuer: string;
	readonly clientId: string;
	/** `client.idTokenSignedResponseAlg`: the one algorithm, when pinned. */
	readonly algorithm?: ConnectionAlgorithm | undefined;
	/** The algorithms accepted when none is pinned; {@link DEFAULT_ALGORITHMS} when absent. */
	readonly algorithms?: readonly ConnectionAlgorithm[] | undefined;
	readonly stepUp?: FixedStepUp | undefined;
	/** Epoch milliseconds; `Date.now()` when absent (oauth4webapi reads it too). */
	readonly now?: (() => number) | undefined;
}

/** The refusal of one check: `PROVIDER_ERROR`, `refused`, naming the check only. */
export function refused(check: string): SocialError {
	return providerError('the ID token', 'refused', { check });
}

/**
 * The algorithms the connection accepts: its pinned one, else `accepted`
 * (`DEFAULT_ALGORITHMS` by default).
 */
export function algorithmsOf(
	pinned: ConnectionAlgorithm | undefined,
	accepted: readonly ConnectionAlgorithm[] = DEFAULT_ALGORITHMS,
): readonly ConnectionAlgorithm[] {
	if (pinned === undefined) return accepted;
	if (!CONNECTION_ALGORITHMS.includes(pinned)) {
		throw new TypeError(
			'oidcConnections: "client.idTokenSignedResponseAlg" is not an accepted algorithm',
		);
	}
	return [pinned];
}

/** The `alg` of an ID token's header, read without trusting anything else in it. */
export function headerAlgorithm(idToken: unknown): string {
	if (typeof idToken !== 'string') throw refused('alg');
	try {
		const header: unknown = JSON.parse(
			Buffer.from(idToken.split('.', 1)[0] ?? '', 'base64url').toString(),
		);
		const alg = (header as { alg?: unknown } | null)?.alg;
		if (typeof alg === 'string') return alg;
	} catch {
		// refused below
	}
	throw refused('alg');
}

/** Refuses an `alg` outside the list, before the signature step fetches a key. */
export function checkAlgorithm(
	idToken: unknown,
	algorithms: readonly ConnectionAlgorithm[],
): string {
	const alg = headerAlgorithm(idToken);
	if (!(algorithms as readonly string[]).includes(alg)) throw refused('alg');
	return alg;
}

/** `iss`, `sub`, `azp` and `iat`: what oauth4webapi leaves open. */
export function checkClaims(
	claims: oauth.IDToken,
	policy: IdTokenPolicy,
	nowSeconds: number,
): void {
	if (claims.iss !== policy.issuer) throw refused('iss');
	const { sub, azp, iat } = claims;
	if (typeof sub !== 'string' || sub === '' || sub.length > MAX_SUB) {
		throw refused('sub');
	}
	if (azp !== undefined && azp !== policy.clientId) throw refused('azp');
	if (Array.isArray(claims.aud) && claims.aud.length > 1 && azp === undefined) {
		throw refused('azp');
	}
	if (typeof iat !== 'number' || !Number.isFinite(iat)) throw refused('iat');
	if (iat > nowSeconds + CLOCK_TOLERANCE) throw refused('iat');
}

/** `at_hash`, when the token carries one; absent is accepted (the code flow makes it optional). */
export async function checkAtHash(
	claims: oauth.IDToken,
	alg: string,
	accessToken: string,
): Promise<void> {
	const claim = claims['at_hash'];
	if (claim === undefined) return;
	if (!(await atHashMatches(alg, claim, accessToken))) throw refused('at_hash');
}

/** The connection's fixed step-up, held by the token's own claims. */
export function requireStepUp(
	claims: oauth.IDToken,
	stepUp: FixedStepUp | undefined,
	nowMs: number,
): void {
	if (stepUp === undefined) return;
	if (!holdsStepUp(claims, stepUp.acrValues, stepUp.maxAge, nowMs)) {
		throw new SocialError(
			'SOCIAL_STEP_UP_UNMET',
			'the ID token: the identity provider did not prove the step-up this provider requires',
		);
	}
}
