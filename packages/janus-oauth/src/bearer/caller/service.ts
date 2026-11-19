/** The caller of an object's service key. */

import type { OAuthBound } from '../../store/types';
import type { BearerApiKey } from './user';

/** A service key as far as the caller needs: an `@softistx/janus` key fits. */
export interface BearerServiceKey {
	readonly id: string;
	readonly name: string;
	readonly scopes: readonly string[] | null;
	readonly bound: OAuthBound | null;
	readonly lastUsedAt: Date | null;
	readonly details?: Readonly<Record<string, unknown>> | null;
}

/**
 * The slice of an `@softistx/janus` instance the caller reads when it takes
 * service keys: `janus()`'s result, configured with `apiKeys.service`.
 */
export interface BearerServiceAccounts {
	authenticate(
		request: Request,
		options: { readonly apiKey: true; readonly service: true },
	): Promise<
		| { readonly via: 'session' }
		| {
				readonly via: 'apiKey';
				readonly user: { readonly id: string };
				readonly apiKey: BearerApiKey;
		  }
		| {
				readonly via: 'serviceKey';
				readonly apiKey: BearerServiceKey;
				readonly scopes: readonly string[];
				readonly bound: OAuthBound;
		  }
		| null
	>;
}

/**
 * An object's service key: no user, and it never leaves its `bound` object.
 * Told apart from {@link BearerCaller} by `kind`.
 */
export interface ServiceKeyCaller {
	readonly kind: 'service-key';
	/** The key's id: what to count calls by and record in an audit. */
	readonly id: string;
	readonly name: string;
	/** The key belongs to no user. */
	readonly userId: null;
	/** What the key may do. */
	readonly scopes: readonly string[];
	readonly authorizationDetails: readonly [];
	/** The object that owns the key. Pin the request to it. */
	readonly bound: OAuthBound;
	/** When the key was last used (this call included), `null` when never. */
	readonly lastUsedAt: Date | null;
	/** What the application attached to the key at creation; absent for none. */
	readonly details?: Readonly<Record<string, unknown>>;
}

/** The caller a service key makes. */
export const serviceKeyCaller = (principal: {
	readonly apiKey: BearerServiceKey;
	readonly scopes: readonly string[];
	readonly bound: OAuthBound;
}): ServiceKeyCaller => {
	const { apiKey } = principal;
	return {
		kind: 'service-key',
		id: apiKey.id,
		name: apiKey.name,
		userId: null,
		scopes: [...principal.scopes],
		authorizationDetails: [],
		bound: { type: principal.bound.type, id: principal.bound.id },
		lastUsedAt: apiKey.lastUsedAt,
		// The core answers `details: null` for a key with none.
		...(apiKey.details == null ? {} : { details: apiKey.details }),
	};
};
