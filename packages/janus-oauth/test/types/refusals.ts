/**
 * What `@softistx/janus-oauth` refuses at compile time, and what it fits: each
 * `@ts-expect-error` is a mistake that must not compile. Checked by
 * `tsc --noEmit`, never run.
 */

import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import { z } from 'zod';
import { oauthResolvers } from '../../src/graphql/index';
import {
	createMemoryOAuthStore,
	createMemorySigningKeys,
	createOAuthEndpoints,
	createOAuthServer,
	type OAuthAuthorizationRequestRecord,
	type OAuthClientRecord,
	type OAuthDynamicRegistration,
	OAuthError,
	type OAuthResourceSelector,
	type OAuthStore,
	type PrivateJwk,
	type PublicJwk,
	rotateSigningKeys,
	type SigningKeyStore,
} from '../../src/index';

const auth = janus({
	user: z.strictObject({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});
const store = createMemoryOAuthStore();
const issuer = 'https://id.example.test';
const resources = { 'https://api.example.test/mcp': { scopes: ['read'] } };

// What createOAuthServer takes: janus()'s result fits as `auth`.
const oauth = createOAuthServer({ auth, store, issuer, resources });
oauthResolvers({ oauth, freshWithin: '5m', scopeLabels: { read: 'Read' } });
const open: OAuthDynamicRegistration = 'open';
const listed: OAuthDynamicRegistration = {
	redirectUris: ['https://chat.example.test/callback'],
};
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	registration: { dynamic: listed, metadataDocuments: true },
	freshWithin: 300_000,
});
void open;

// A freshness written as a bare number: the resolvers want a unit.
// @ts-expect-error freshWithin is a duration with its unit, '5m'
oauthResolvers({ oauth, freshWithin: 300 });

// A duration the parser has no unit for.
// @ts-expect-error '5 minutes' is not a Duration
oauthResolvers({ oauth, freshWithin: '5 minutes' });

// No server behind the resolvers.
// @ts-expect-error oauth is required
oauthResolvers({});

// A registration policy that is neither of the two words nor a list.
// @ts-expect-error 'closed' is not 'off' | 'open' | { redirectUris }
const closed: OAuthDynamicRegistration = 'closed';
void closed;

// One redirect URI where a list is wanted.
// @ts-expect-error redirectUris is a list of URIs
const oneUri: OAuthDynamicRegistration = { redirectUris: 'https://a.example' };
void oneUri;

// PKCE is S256 only: a record cannot say 'plain'.
const plain: OAuthAuthorizationRequestRecord = {
	id: 'r',
	clientId: 'c',
	redirectUri: 'https://client.example.test/callback',
	resource: 'https://api.example.test/mcp',
	scopes: ['read'],
	state: null,
	codeChallenge: 'x',
	// @ts-expect-error codeChallengeMethod is 'S256'
	codeChallengeMethod: 'plain',
	createdAt: new Date(),
	expiresAt: new Date(),
};
void plain;

// A client that came by neither path.
const imported: OAuthClientRecord = {
	id: 'c',
	name: 'n',
	redirectUris: [],
	// @ts-expect-error source is 'registered' | 'metadata'
	source: 'imported',
	createdAt: new Date(),
	expiresAt: null,
};
void imported;

// A store missing a method: refused where it is wired, not at the first call.
declare const halfStore: Omit<OAuthStore, 'rotateRefreshToken'>;
// @ts-expect-error rotateRefreshToken is part of the port
createOAuthServer({ auth, store: halfStore, issuer, resources });

// An issuer and resources are not optional.
// @ts-expect-error issuer and resources are required
createOAuthServer({ auth, store });

// Scopes of a resource are a list.
createOAuthServer({
	auth,
	store,
	issuer,
	// @ts-expect-error scopes is a list of names
	resources: { 'https://api.example.test/mcp': { scopes: 'read' } },
});

// An error code RFC 6749 does not define.
// @ts-expect-error 'server_error' is not an OAuthErrorCode this package throws
new OAuthError('server_error', 'nope');

// A record is read-only once handed over.
const record: OAuthClientRecord = {
	id: 'c',
	name: 'n',
	redirectUris: ['https://client.example.test/callback'],
	source: 'registered',
	createdAt: new Date(),
	expiresAt: null,
};
// @ts-expect-error redirectUris is readonly
record.redirectUris.push('https://evil.example');

// A selector names exactly one of `equals` and `differs`.
// @ts-expect-error equals and differs together are refused
const both: OAuthResourceSelector = { equals: 'a', differs: 'b' };
// @ts-expect-error a selector with neither key is refused
const neither: OAuthResourceSelector = {};
void both;
void neither;

// Each of the two shapes alone must keep compiling.
const equalsOnly: OAuthResourceSelector = { equals: 'https://a.example.test' };
const differsOnly: OAuthResourceSelector = {
	differs: 'https://a.example.test',
};
void equalsOnly;
void differsOnly;

// Signing keys: the algorithm is ES256 or EdDSA.
const keys = createMemorySigningKeys();
const rs256: Parameters<typeof rotateSigningKeys>[1] = {
	now: new Date(),
	lead: '1h',
	retireAfter: '2h',
	// @ts-expect-error RS256 is not a SigningAlg this package generates
	alg: 'RS256',
};
void rs256;
// ES256 (the default) and EdDSA keep compiling.
rotateSigningKeys(keys, { now: new Date(), lead: '1h', retireAfter: '2h' });
rotateSigningKeys(keys, {
	now: new Date(),
	lead: '1h',
	retireAfter: '2h',
	alg: 'EdDSA',
});

// A signing-key store has all four methods; promote is the atomic one.
// @ts-expect-error a store missing promote is not a SigningKeyStore
const noPromote: SigningKeyStore = {
	findKeys: keys.findKeys,
	findPublicKeys: keys.findPublicKeys,
	insertKey: keys.insertKey,
	retire: keys.retire,
};
void noPromote;

// A private JWK is not a public one: `d` must not travel into a JWKS.
const privateJwk: PrivateJwk = {
	kty: 'EC',
	crv: 'P-256',
	x: 'x',
	y: 'y',
	kid: 'k',
	alg: 'ES256',
	use: 'sig',
	d: 'secret',
};
// @ts-expect-error a PrivateJwk carries d, so it is refused where a PublicJwk is expected
const published: PublicJwk = privateJwk;
void published;

// JWT access tokens: the format needs the keys that sign them, and is one of two.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	accessTokens: { format: 'jwt', keys },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	accessTokens: { format: 'opaque' },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error format 'jwt' needs the keys that sign the tokens
	accessTokens: { format: 'jwt' },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error 'paseto' is not an access token format
	accessTokens: { format: 'paseto', keys },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error opaque tokens take no keys
	accessTokens: { format: 'opaque', keys },
});

// Introspection admits a caller for every resource (true) or for a list of them.
createOAuthEndpoints(oauth, {
	consentUrl: '/consent',
	introspection: {
		authorize: () => ({ resources: ['https://api.example.test/mcp'] }),
	},
});
createOAuthEndpoints(oauth, {
	consentUrl: '/consent',
	// @ts-expect-error a caller is true, false or { resources }, not a string
	introspection: { authorize: () => 'yes' },
});
