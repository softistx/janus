import type {
	OAuthAccessTokenRecord,
	OAuthAuthorizationRequestRecord,
	OAuthClientRecord,
	OAuthCodeRecord,
	OAuthGrantRecord,
	OAuthRefreshTokenRecord,
} from '../types';

/** What the store holds: one map per kind of record, shared by the per-kind methods. */
export interface MemoryContext {
	readonly clients: Map<string, OAuthClientRecord>;
	readonly requests: Map<string, OAuthAuthorizationRequestRecord>;
	readonly codes: Map<string, OAuthCodeRecord>;
	readonly grants: Map<string, OAuthGrantRecord>;
	readonly access: Map<string, OAuthAccessTokenRecord>;
	readonly refresh: Map<string, OAuthRefreshTokenRecord>;
}

export function createMemoryContext(): MemoryContext {
	return {
		clients: new Map(),
		requests: new Map(),
		codes: new Map(),
		grants: new Map(),
		access: new Map(),
		refresh: new Map(),
	};
}
