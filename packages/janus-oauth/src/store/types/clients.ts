import type { OAuthClientId } from './ids';

/** How a client came to be known: registered by itself, or read from its metadata document. */
export type OAuthClientSource = 'registered' | 'metadata';

/** A client application allowed to ask for authorization. */
export interface OAuthClientRecord {
	readonly id: OAuthClientId;
	readonly name: string;
	/** Exact-match redirect URIs; a request naming another is refused. */
	readonly redirectUris: readonly string[];
	readonly source: OAuthClientSource;
	readonly createdAt: Date;
	/** When a `metadata` client must be fetched again; `null` for a registered one. */
	readonly expiresAt: Date | null;
}
