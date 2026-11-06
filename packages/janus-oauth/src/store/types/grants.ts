import type { Id } from '@softistx/janus';
import type { OAuthClientId, OAuthGrantId } from './ids';

/**
 * What a user allowed: one client, for one protected resource, with a set of
 * scopes. **One per user x client x resource.**
 */
export interface OAuthGrantRecord {
	readonly id: OAuthGrantId;
	readonly userId: Id;
	readonly clientId: OAuthClientId;
	readonly resource: string;
	/** A set: no duplicate, sorted. */
	readonly scopes: readonly string[];
	readonly createdAt: Date;
	/** When the scopes were last set by a consent. */
	readonly updatedAt: Date;
	/** `null` while the grant stands. */
	readonly revokedAt: Date | null;
}
