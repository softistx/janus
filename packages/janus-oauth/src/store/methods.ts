import type {
	OAuthApprovalUndo,
	OAuthDeviceAuthorizations,
	OAuthSessionRevocation,
	OAuthStore,
} from './types';

/** The four methods of the optional `device` capability: all or none. */
export const OAUTH_DEVICE_METHODS = [
	'insertDeviceAuthorization',
	'findDeviceAuthorization',
	'decideDeviceAuthorization',
	'pollDeviceAuthorization',
] as const satisfies readonly (keyof OAuthDeviceAuthorizations)[];

/** A method of the `device` capability, by name. */
export type OAuthDeviceMethod = (typeof OAUTH_DEVICE_METHODS)[number];

/** The two methods of the optional `undo` capability: both or neither. */
export const OAUTH_UNDO_METHODS = [
	'withdrawApproval',
	'restoreGrant',
] as const satisfies readonly (keyof OAuthApprovalUndo)[];

/** A method of the `undo` capability, by name. */
export type OAuthUndoMethod = (typeof OAUTH_UNDO_METHODS)[number];

/** The two methods of the optional `sessionRevocation` capability: both or neither. */
export const OAUTH_SESSION_REVOCATION_METHODS = [
	'revokeSession',
	'isSessionRevoked',
] as const satisfies readonly (keyof OAuthSessionRevocation)[];

/** A method of the `sessionRevocation` capability, by name. */
export type OAuthSessionRevocationMethod =
	(typeof OAUTH_SESSION_REVOCATION_METHODS)[number];

/**
 * Every method of the required port, as a record the compiler checks: a
 * method added to `OAuthStore` fails here until it is listed, so neither
 * `assertOAuthStore` nor the conformance suite can go on missing it.
 */
const METHODS = {
	upsertClient: true,
	findClient: true,
	deleteClient: true,
	insertAuthorizationRequest: true,
	findAuthorizationRequest: true,
	consumeAuthorizationRequest: true,
	insertOAuthCode: true,
	consumeOAuthCode: true,
	upsertGrant: true,
	findGrant: true,
	findUserGrant: true,
	listUserGrants: true,
	revokeGrant: true,
	revokeUserGrants: true,
	revokeGrantsByResource: true,
	deleteUserGrants: true,
	insertAccessToken: true,
	findAccessToken: true,
	revokeAccessToken: true,
	insertRefreshToken: true,
	findRefreshToken: true,
	revokeRefreshToken: true,
	rotateRefreshToken: true,
} as const satisfies Record<
	Exclude<
		keyof OAuthStore,
		| 'deleteExpiredOAuthRecords'
		| 'listClients'
		| 'countClients'
		| 'listClientGrants'
		| 'revokeClientGrants'
		| 'listBoundGrants'
		| 'listGrantsBySid'
		| 'claimRefreshReuse'
		| 'revokeTokenChain'
		| OAuthDeviceMethod
		| OAuthUndoMethod
		| OAuthSessionRevocationMethod
	>,
	true
>;

/** A required method of the store port, by name. */
export type OAuthStoreMethod = keyof typeof METHODS;

/** The optional listing methods of the port, `claimRefreshReuse`, `revokeTokenChain`, and the `bound`, `session`, `device`, `undo` and `sessionRevocation` capabilities', by name. */
export type OAuthOptionalStoreMethod =
	| 'listClients'
	| 'countClients'
	| 'listClientGrants'
	| 'revokeClientGrants'
	| 'listBoundGrants'
	| 'listGrantsBySid'
	| 'claimRefreshReuse'
	| 'revokeTokenChain'
	| OAuthDeviceMethod
	| OAuthUndoMethod
	| OAuthSessionRevocationMethod;

export const OAUTH_STORE_METHODS = Object.keys(
	METHODS,
) as readonly OAuthStoreMethod[];

/**
 * The store checked, or a wiring refusal: a `TypeError` naming the first
 * method it lacks. For the code that takes a store, to call at wiring time
 * rather than at the first request.
 */
export function assertOAuthStore(
	store: unknown,
	where = 'oauth store',
): asserts store is OAuthStore {
	if (typeof store !== 'object' || store === null) {
		throw new TypeError(`${where}: pass an OAuthStore`);
	}
	const missing = OAUTH_STORE_METHODS.find(
		(method) =>
			typeof (store as Record<string, unknown>)[method] !== 'function',
	);
	if (missing !== undefined) {
		throw new TypeError(`${where}: the store has no ${missing}() method`);
	}
	const record = store as Record<string, unknown>;
	assertAllOrNone(record, OAUTH_DEVICE_METHODS, 'device', where);
	assertAllOrNone(record, OAUTH_UNDO_METHODS, 'undo', where);
	assertAllOrNone(
		record,
		OAUTH_SESSION_REVOCATION_METHODS,
		'sessionRevocation',
		where,
	);
}

/** An optional capability is all of its methods or none: a store with some is a wiring mistake. */
function assertAllOrNone(
	store: Record<string, unknown>,
	methods: readonly string[],
	capability: string,
	where: string,
): void {
	const has = (method: string) => typeof store[method] === 'function';
	if (!methods.some(has)) return;
	const missing = methods.find((method) => !has(method));
	if (missing !== undefined) {
		throw new TypeError(
			`${where}: the store has no ${missing}() method; the ${capability} capability takes all of ${methods.join(', ')} or none`,
		);
	}
}
