/**
 * What pushed authorization requests (RFC 9126) refuse. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import {
	createMemoryDPoPReplayCache,
	createOAuthServer,
	type OAuthPushedAuthorization,
	type OAuthPushedRequestOptions,
} from '../../../src/index';
import { auth, issuer, oauth, resources, store } from '../setup';

// What compiles: the endpoint on, its options, a lifetime, a client that requires it.
const options: OAuthPushedRequestOptions = { required: true };
const server = createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	pushedAuthorizationRequests: options,
	lifetimes: { pushedRequest: '60s' },
});
void server.pushAuthorizationRequest({ client_id: 'app' });
void server.pushAuthorizationRequest({ client_id: 'app' }, null);
void oauth.createClient({
	name: 'App',
	redirectUris: ['https://app.example.test/cb'],
	requirePushedAuthorizationRequests: true,
});

// The options are an object, not a bare flag.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error pushedAuthorizationRequests is an options object, not a boolean
	pushedAuthorizationRequests: true,
});

// Requiring it is a flag, not a policy word.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error required is a boolean
	pushedAuthorizationRequests: { required: 'always' },
});

// A duration written in words.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	lifetimes: {
		// @ts-expect-error '60 seconds' is not a Duration
		pushedRequest: '60 seconds',
	},
});

// `required` is a flag or a function of the client, not a word or a string answer.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	pushedAuthorizationRequests: { required: (client) => client.id !== 'legacy' },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error the function answers a boolean, not a string
	pushedAuthorizationRequests: { required: () => 'yes' },
});

createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error the function answers synchronously, not a promise
	pushedAuthorizationRequests: { required: async () => false },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	dpop: {
		replay: createMemoryDPoPReplayCache(),
		required: (c) => c.id !== 'x',
	},
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error the function answers a boolean, not a string
	dpop: { replay: createMemoryDPoPReplayCache(), required: () => 'yes' },
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error the function answers synchronously, not a promise
	dpop: { replay: createMemoryDPoPReplayCache(), required: async () => false },
});

// A client's flag is a boolean, not a word.
void oauth.createClient({
	name: 'App',
	redirectUris: ['https://app.example.test/cb'],
	// @ts-expect-error requirePushedAuthorizationRequests is a boolean
	requirePushedAuthorizationRequests: 'yes',
});

// The answer is read, not written to.
declare const pushed: OAuthPushedAuthorization;
// @ts-expect-error requestUri is readonly
pushed.requestUri = 'urn:ietf:params:oauth:request_uri:x';

// The lifetime is a number of seconds, not a string.
// @ts-expect-error expiresIn is a number
const expires: string = pushed.expiresIn;
void expires;

// The push takes the request's parameters, not a bare client id.
// @ts-expect-error params is an object of strings
void server.pushAuthorizationRequest('app');
