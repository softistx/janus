/**
 * What DPoP (RFC 9449) refuses. Each `@ts-expect-error` is a mistake that must not compile. Checked by
 * `bun check`, never run.
 */

import {
	createMemoryDPoPReplayCache,
	createOAuthServer,
	type DPoPAlgorithm,
	type DPoPRequest,
	type OAuthDPoPOptions,
} from '../../../src/index';
import { auth, issuer, oauth, resources, store } from '../setup';

// What compiles: the options, the replay cache, a client that requires proofs, a token request with its proof.
const options: OAuthDPoPOptions = {
	algorithms: ['ES256', 'PS256'],
	proofLifetime: '30s',
	required: true,
	replay: createMemoryDPoPReplayCache(),
};
const server = createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	dpop: options,
});
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	dpop: { nonce: { secret: 'a secret' } },
});
const request: DPoPRequest = {
	proof: null,
	method: 'POST',
	url: `${issuer}/token`,
};
void server.exchange({ grant_type: 'refresh_token' }, null, request);
void oauth.createClient({
	name: 'App',
	redirectUris: ['https://app.example.test/cb'],
	dpopBoundAccessTokens: true,
});
const settings:
	| false
	| {
			readonly required: boolean;
			readonly algorithms: readonly DPoPAlgorithm[];
	  } = server.dpop;
void settings;

// The options are an object, not a bare flag.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error dpop is an options object, not a boolean
	dpop: true,
});

// Requiring it is a flag, not a policy word.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error required is a boolean
	dpop: { required: 'always', nonce: { secret: 'a secret' } },
});

// The algorithms are a closed list.
createOAuthServer({
	auth,
	store,
	issuer,
	resources,
	// @ts-expect-error RS256 is not an accepted proof algorithm
	dpop: { algorithms: ['RS256'], nonce: { secret: 'a secret' } },
});

// The client's flag is a boolean.
void oauth.createClient({
	name: 'App',
	redirectUris: ['https://app.example.test/cb'],
	// @ts-expect-error dpopBoundAccessTokens is a boolean
	dpopBoundAccessTokens: 'yes',
});

// The server's DPoP summary is read-only.
// @ts-expect-error dpop is read-only
server.dpop = false;
