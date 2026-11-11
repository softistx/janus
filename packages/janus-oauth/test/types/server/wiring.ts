/**
 * What the `createOAuthServer` and `createOAuthEndpoints` options refuse. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import { oauthResolvers } from '../../../src/graphql/index';
import {
	createOAuthEndpoints,
	createOAuthServer,
	type OAuthDynamicRegistration,
	type OAuthStore,
} from '../../../src/index';
import { auth, issuer, oauth, resources, store } from '../setup';

// What createOAuthServer takes: janus()'s result fits as `auth`.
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

// The default resource is a URL, not a flag.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error defaultResource is a string
	defaultResource: true,
});

// The token response hook answers extra fields (an object), or nothing.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error a hook cannot answer a bare string
	tokenResponse: () => 'id_token',
});

// A confidential client is made with a method the server offers.
void oauth.createClient({
	name: 'App',
	redirectUris: ['https://client.example.test/callback'],
	// @ts-expect-error private_key_jwt is not offered
	tokenEndpointAuthMethod: 'private_key_jwt',
});
