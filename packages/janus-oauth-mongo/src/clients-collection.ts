import { defineCollection } from '@softistx/mongo';
import { z } from 'zod';
import { at } from './collection-fields';

/** Seconds a lapsed metadata client stays before the TTL monitor drops it: 24 hours. Storage hygiene only: the server never serves a stale copy after a failed refetch. */
export const CLIENT_GRACE_SECONDS = 24 * 60 * 60;

export const oauthClients = defineCollection({
	name: 'oauthClients',
	schema: z.object({
		/** The `client_id`: an opaque id, or the HTTPS URL of a metadata document. */
		_id: z.string(),
		name: z.string(),
		redirectUris: z.array(z.string()),
		/** Where an RP-initiated logout may send the user back to; absent means none. */
		postLogoutRedirectUris: z.array(z.string()).optional(),
		/** Where a back-channel logout token is POSTed; absent means none. */
		backchannelLogoutUri: z.string().optional(),
		/** Absent means `false`. */
		backchannelLogoutSessionRequired: z.boolean().optional(),
		source: z.enum(['registered', 'metadata']),
		createdAt: at,
		/** `null` for a registered client, which the TTL monitor then never drops. */
		expiresAt: at.nullable(),
		/** Absent for a public client (`none`). */
		tokenEndpointAuthMethod: z.enum(['none', 'client_secret_basic']).optional(),
		/** `sha256(client secret)`, hex; the secret itself is never stored. Absent for a public client. */
		secretHash: z.string().optional(),
		/** Absent means both grant types. */
		grantTypes: z
			.array(
				z.enum([
					'authorization_code',
					'refresh_token',
					'urn:ietf:params:oauth:grant-type:device_code',
					'urn:ietf:params:oauth:grant-type:token-exchange',
					'client_credentials',
				]),
			)
			.optional(),
		/** Absent means not required. */
		requirePushedAuthorizationRequests: z.boolean().optional(),
		/** Absent means not required. */
		dpopBoundAccessTokens: z.boolean().optional(),
		/** The authorization details types the client may use (RFC 9396 §10.2); absent means none. */
		authorizationDetailsTypes: z.array(z.string()).optional(),
		/** The scopes the client may ask for at the `client_credentials` grant; absent means none. */
		allowedScopes: z.array(z.string()).optional(),
		/** The scopes a `client_credentials` request with no `scope` gets; absent means none. */
		defaultScopes: z.array(z.string()).optional(),
	}),
	indexes: [
		{
			key: { expiresAt: 1 },
			name: 'expiry',
			expireAfterSeconds: CLIENT_GRACE_SECONDS,
		},
		/** `countClients({ source })` counts from it; behind `partition` in the partitioned layout, where it also serves the count of a whole partition. */
		{ key: { source: 1 }, name: 'source' },
	],
});
