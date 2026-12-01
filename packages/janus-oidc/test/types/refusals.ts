/**
 * What `@softistx/janus-oidc` refuses at compile time, and what it fits: each
 * `@ts-expect-error` is a mistake that must not compile. Checked by
 * `tsc --noEmit`, never run.
 */

import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import {
	createMemoryOAuthStore,
	createMemorySigningKeys,
	createOAuthEndpoints,
	createOAuthIssuers,
	createOAuthServer,
} from '@softistx/janus-oauth';
import { z } from 'zod';
import {
	createOidcProvider,
	type OidcClaims,
	type OidcEndpoints,
	type OidcIssuers,
} from '../../src/index';

const issuer = 'https://id.example.test';
const resource = 'https://api.example.test/mcp';
const keys = createMemorySigningKeys();
const auth = janus({
	user: z.strictObject({ email: z.email() }),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher(),
});

// What it fits: claims sync or async, the standard claims typed and any claim
// of your own beside them, and the hook wired into the server.
const oidc = createOidcProvider({
	claims: async ({ id }, scopes) => ({
		name: id,
		email: 'ada@example.test',
		email_verified: true,
		address: { country: 'GB' },
		updated_at: scopes.length,
		roles: ['admin'],
	}),
	scopeClaims: { roles: ['roles'] },
	idToken: { lifetime: '10m', includeClaims: true },
	paths: { userinfo: '/me' },
});
createOidcProvider({ claims: () => ({}) });
// The third argument names the issuer; a callback may use it or ignore it.
createOidcProvider({
	claims: (_user, _scopes, { issuer: from }) => ({ iss_seen: from }),
});
const oauth = createOAuthServer({
	auth,
	store: createMemoryOAuthStore(),
	issuer,
	resources: { [resource]: { scopes: ['openid'] } },
	accessTokens: { format: 'jwt', keys },
	tokenResponse: oidc.tokenResponse({ issuer, keys }),
});
const endpoints = createOAuthEndpoints(oauth, { consentUrl: '/consent' });
const provider: OidcEndpoints = oidc.endpoints(oauth, endpoints, { resource });
const response: Promise<Response> = provider.userinfo(new Request(issuer));
const issuers = createOAuthIssuers({
	resolve: () => ({ issuer, version: '1' }),
	build: () => ({
		auth,
		store: createMemoryOAuthStore(),
		issuer,
		resources: { [resource]: { scopes: ['openid'] } },
	}),
	endpoints: { consentUrl: '/consent' },
});
const withoutHandle = createOAuthIssuers({
	resolve: () => ({ issuer, version: '1' }),
	build: () => ({
		auth,
		store: createMemoryOAuthStore(),
		issuer,
		resources: { [resource]: { scopes: ['openid'] } },
	}),
});
const several: OidcIssuers = oidc.issuers(issuers, {
	resource: () => resource,
});
const maybe: Promise<Response | null> = several.handle(new Request(issuer));
const claims: OidcClaims = { name: 'Ada', anything: 1 };

// Plausible mistakes.

// @ts-expect-error claims is required
createOidcProvider({});

// @ts-expect-error claims is a function of the user, not an object
createOidcProvider({ claims: { name: 'Ada' } });

// @ts-expect-error a standard claim keeps its type: email_verified is a boolean
createOidcProvider({ claims: () => ({ email_verified: 'yes' }) });

// @ts-expect-error a standard claim keeps its type: updated_at is a number
createOidcProvider({ claims: () => ({ updated_at: '2026-11-11' }) });

// @ts-expect-error sub is the user id; the provider writes it
createOidcProvider({ claims: () => ({ sub: 'someone-else' }) });

// @ts-expect-error the address is an object, not a string
createOidcProvider({ claims: () => ({ address: '1 Main St' }) });

const byEmail = (user: { email: string }) => ({ name: user.email });
// @ts-expect-error claims are asked with an id, not a user record
createOidcProvider({ claims: byEmail });

// @ts-expect-error scopeClaims lists claim names per scope
createOidcProvider({ claims: () => ({}), scopeClaims: { roles: 'roles' } });

// @ts-expect-error includeClaims is a boolean
createOidcProvider({ claims: () => ({}), idToken: { includeClaims: 'yes' } });

// @ts-expect-error a lifetime is a duration, not a bare word
createOidcProvider({ claims: () => ({}), idToken: { lifetime: 'long' } });

// @ts-expect-error the userinfo path is a string
createOidcProvider({ claims: () => ({}), paths: { userinfo: 42 } });

// @ts-expect-error the hook needs the issuer
oidc.tokenResponse({ keys });

// @ts-expect-error the hook needs the signing keys
oidc.tokenResponse({ issuer });

// @ts-expect-error the keys are a signing key store, not a JWKS
oidc.tokenResponse({ issuer, keys: { keys: [] } });

// @ts-expect-error endpoints needs the resource userinfo accepts tokens for
oidc.endpoints(oauth, endpoints, {});

// @ts-expect-error endpoints takes the OAuth endpoints, not their options
oidc.endpoints(oauth, { consentUrl: '/consent' }, { resource });

// @ts-expect-error issuers takes the issuers, not one server
oidc.issuers(oauth, { resource });

// @ts-expect-error issuers needs the issuers' endpoints: without them there is no handle
oidc.issuers(withoutHandle, { resource });

// @ts-expect-error issuers needs a resource
oidc.issuers(issuers, {});

// @ts-expect-error the per-issuer resource is a function of the issuer string
oidc.issuers(issuers, { resource: (issuerId: number) => String(issuerId) });

// @ts-expect-error the handlers are read-only: reassigning a route is not a thing
provider.urls = { discovery: '', userinfo: '' };

// @ts-expect-error handle answers a Response or null, not always a Response
const sure: Promise<Response> = several.handle(new Request(issuer));

export { claims, maybe, response, sure };

// A function of the issuer is a valid scopeClaims, sync or async.
createOidcProvider({
	claims: () => ({}),
	scopeClaims: ({ issuer }) => ({ [issuer]: ['roles'] }),
});
createOidcProvider({
	claims: () => ({}),
	scopeClaims: async () => ({ roles: ['roles'] }),
});

createOidcProvider({
	claims: () => ({}),
	// @ts-expect-error a scopeClaims function returns lists of claim names
	scopeClaims: () => ({ roles: 'roles' }),
});

// RP-initiated logout: what fits, then the plausible mistakes.
const hooks = {
	endSession: async () => 'ended' as const,
	confirm: () => new Response('confirm'),
	defaultRedirect: '/signed-out',
};
createOidcProvider({ claims: () => ({}), endSession: hooks });
createOidcProvider({
	claims: () => ({}),
	endSession: { ...hooks, endSession: () => 'otherUser' },
});

createOidcProvider({
	claims: () => ({}),
	endSession: {
		...hooks,
		// @ts-expect-error the hook answers 'ended' or 'otherUser', not a boolean
		endSession: async () => true,
	},
});

createOidcProvider({
	claims: () => ({}),
	// @ts-expect-error defaultRedirect is required: a logout without a redirect URI needs somewhere to land
	endSession: { endSession: hooks.endSession, confirm: hooks.confirm },
});

createOidcProvider({
	claims: () => ({}),
	// @ts-expect-error confirm is required: a missing or invalid hint needs the application's page
	endSession: { endSession: hooks.endSession, defaultRedirect: '/out' },
});

createOidcProvider({
	claims: () => ({}),
	// @ts-expect-error defaultRedirect is a string, not a URL object
	endSession: { ...hooks, defaultRedirect: new URL('https://x.example.test') },
});

createOidcProvider({
	claims: () => ({}),
	// @ts-expect-error a timeout is a duration (a number or '5s'), not a flag
	backchannelLogout: { timeout: true },
});

// @ts-expect-error clientIds is required: the provider keeps no sessions to find the clients
void oidc.backchannelLogout(null as never, { subject: 'user-1' });
