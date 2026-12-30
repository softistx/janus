import type {
	OAuthAccessTokenRecord,
	OAuthAuthorizationRequestRecord,
	OAuthClientRecord,
	OAuthCodeRecord,
	OAuthDeviceAuthorizationRecord,
	OAuthGrantRecord,
	OAuthRefreshTokenRecord,
} from '../types';

/** What the store holds: one map per kind of record, shared by the per-kind methods. */
export interface MemoryContext {
	readonly clients: Map<string, OAuthClientRecord>;
	readonly requests: Map<string, OAuthAuthorizationRequestRecord>;
	readonly codes: Map<string, OAuthCodeRecord>;
	/** Keyed by `deviceCodeHash`. */
	readonly devices: Map<string, OAuthDeviceAuthorizationRecord>;
	readonly grants: Map<string, OAuthGrantRecord>;
	readonly access: Map<string, OAuthAccessTokenRecord>;
	readonly refresh: Map<string, OAuthRefreshTokenRecord>;
	/** The tolerated uses claimed of a spent refresh token, by its hash. */
	readonly reuses: Map<string, number>;
	/** The tombstones of revoked sessions, by `sid`: each lapses at its `expiresAt`. */
	readonly endedSessions: Map<string, { readonly expiresAt: Date }>;
}

export function createMemoryContext(): MemoryContext {
	return {
		clients: new Map(),
		requests: new Map(),
		codes: new Map(),
		devices: new Map(),
		grants: new Map(),
		access: new Map(),
		refresh: new Map(),
		reuses: new Map(),
		endedSessions: new Map(),
	};
}
