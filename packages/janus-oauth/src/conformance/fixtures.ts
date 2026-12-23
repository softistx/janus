/**
 * What the cases share. A case opens nothing of its own: it runs against the
 * empty store its harness opened, and passes every time in explicitly — a
 * store never reads a clock, so neither does a case.
 */

import { mintId } from '@softistx/janus';
import { hashOAuthSecret } from '../secrets';
import { OAUTH_DEVICE_METHODS } from '../store/methods';
import type {
	OAuthAccessTokenRecord,
	OAuthAuthorizationRequestRecord,
	OAuthClientRecord,
	OAuthCodeRecord,
	OAuthDeviceAuthorizationRecord,
	OAuthDeviceAuthorizations,
	OAuthDeviceDecision,
	OAuthGrantRecord,
	OAuthRefreshTokenRecord,
	OAuthStore,
} from '../store/types';

/**
 * The instant every case counts from. A century ahead on purpose: the records
 * dated from it expire, and a store with a TTL monitor (MongoDB's) deletes
 * those whose expiry the real clock has passed, in the middle of a case.
 */
export const T0 = Date.UTC(2126, 10, 3, 12, 0, 0);
/** `T0` plus `ms`. */
export const at = (ms: number): Date => new Date(T0 + ms);
/** A lifetime long enough that nothing lapses in a case that is not about expiry. */
export const HOUR = 3_600_000;

/** The hash of a name: a distinct, well-formed secret hash per call site. */
export const hashOf = (name: string): string => hashOAuthSecret(name);

/** A DPoP key thumbprint (RFC 7638, base64url SHA-256) for the cases that carry one. */
export const JKT = '0ZcOCORZNYy-DWpqq30jZyJGHTN0d2HglBV3uiguA4I';

export const RESOURCE = 'https://api.example.com/mcp';

export function clientOf(
	overrides: Partial<OAuthClientRecord> = {},
): OAuthClientRecord {
	return {
		id: 'client-1',
		name: 'Ｒ Notes — ÿ',
		redirectUris: ['https://app.example.com/cb', 'http://127.0.0.1/cb'],
		source: 'registered',
		createdAt: at(-1_234),
		expiresAt: null,
		...overrides,
	};
}

export function requestOf(
	overrides: Partial<OAuthAuthorizationRequestRecord> = {},
): OAuthAuthorizationRequestRecord {
	return {
		id: 'req-1',
		clientId: 'client-1',
		redirectUri: 'https://app.example.com/cb',
		resource: RESOURCE,
		scopes: ['read', 'write'],
		state: 'st&te=1',
		codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
		codeChallengeMethod: 'S256',
		createdAt: at(-1_234),
		expiresAt: at(10 * 60_000),
		...overrides,
	};
}

export function codeOf(
	overrides: Partial<OAuthCodeRecord> = {},
): OAuthCodeRecord {
	return {
		codeHash: hashOf('code-1'),
		clientId: 'client-1',
		userId: mintId(T0),
		grantId: mintId(T0),
		redirectUri: 'https://app.example.com/cb',
		resource: RESOURCE,
		scopes: ['read', 'write'],
		codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
		codeChallengeMethod: 'S256',
		createdAt: at(-1_234),
		expiresAt: at(60_000),
		consumedAt: null,
		...overrides,
	};
}

export function grantOf(
	overrides: Partial<OAuthGrantRecord> = {},
): OAuthGrantRecord {
	return {
		id: mintId(T0),
		userId: mintId(T0),
		clientId: 'client-1',
		resource: RESOURCE,
		scopes: ['read', 'write'],
		createdAt: at(-1_234),
		updatedAt: at(-1_234),
		revokedAt: null,
		...overrides,
	};
}

export function accessOf(
	grant: OAuthGrantRecord,
	name: string,
	overrides: Partial<OAuthAccessTokenRecord> = {},
): OAuthAccessTokenRecord {
	return {
		tokenHash: hashOf(`access-${name}`),
		grantId: grant.id,
		userId: grant.userId,
		clientId: grant.clientId,
		resource: grant.resource,
		scopes: grant.scopes,
		createdAt: at(0),
		expiresAt: at(HOUR),
		revokedAt: null,
		...overrides,
	};
}

export function refreshOf(
	grant: OAuthGrantRecord,
	name: string,
	overrides: Partial<OAuthRefreshTokenRecord> = {},
): OAuthRefreshTokenRecord {
	return {
		tokenHash: hashOf(`refresh-${name}`),
		grantId: grant.id,
		userId: grant.userId,
		clientId: grant.clientId,
		resource: grant.resource,
		scopes: grant.scopes,
		createdAt: at(0),
		expiresAt: at(30 * 24 * HOUR),
		absoluteExpiresAt: at(90 * 24 * HOUR),
		rotatedAt: null,
		revokedAt: null,
		...overrides,
	};
}

/** A pending device authorization, 10 minutes to live, polled every 5 s. */
export function deviceOf(
	overrides: Partial<OAuthDeviceAuthorizationRecord> = {},
): OAuthDeviceAuthorizationRecord {
	return {
		deviceCodeHash: hashOf('device-1'),
		userCodeHash: hashOf('user-1'),
		clientId: 'client-1',
		resource: RESOURCE,
		scopes: ['read', 'write'],
		intervalMs: 5_000,
		lastPolledAt: null,
		status: 'pending',
		createdAt: at(-1_234),
		expiresAt: at(10 * 60_000),
		consumedAt: null,
		...overrides,
	};
}

/** An approval of a device authorization by a user, under a grant. */
export function approvalOf(
	overrides: Partial<Extract<OAuthDeviceDecision, { status: 'approved' }>> = {},
): OAuthDeviceDecision {
	return {
		status: 'approved',
		userId: mintId(T0),
		grantId: mintId(T0),
		scopes: ['read'],
		...overrides,
	};
}

/** The store's device methods, or a failure when it has only some of them: the suite never runs a half capability. */
export function deviceStoreOf(
	store: OAuthStore,
): Required<OAuthDeviceAuthorizations> & OAuthStore {
	const missing = OAUTH_DEVICE_METHODS.find((m) => store[m] === undefined);
	if (missing !== undefined) {
		throw new Error(
			`the store has no ${missing}(): the device capability is all four methods or none`,
		);
	}
	return store as Required<OAuthDeviceAuthorizations> & OAuthStore;
}
