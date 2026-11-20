/**
 * What the client_credentials options (RFC 6749 section 4.4) refuse. Each `@ts-expect-error` is a mistake that must not compile.
 * Checked by `bun check`, never run.
 */

import {
	CLIENT_CREDENTIALS_GRANT,
	createOAuthServer,
	type OAuthClientGrantType,
} from '../../../src/index';
import { auth, issuer, resources, store } from '../setup';

// What compiles: the flag, and the constant as a client's grant type.
createOAuthServer({ auth, store, issuer, resources, clientCredentials: true });
const grant: OAuthClientGrantType = CLIENT_CREDENTIALS_GRANT;
void grant;

// The grant is a flag, not an options object.
// @ts-expect-error clientCredentials is a boolean
createOAuthServer({ auth, store, issuer, resources, clientCredentials: {} });

// The grant type is spelled as the RFC does.
// @ts-expect-error 'clientCredentials' is not a grant type
const wrong: OAuthClientGrantType = 'clientCredentials';
void wrong;

// The principal narrows on `subjectType`; without the opt-in it is always a user's.
const server = createOAuthServer({ auth, store, issuer, resources });
declare const incoming: Request;
const user = await server.authenticate(incoming, { resource: issuer });
user?.userId satisfies string | undefined;
const either = await server.authenticate(incoming, {
	resource: issuer,
	clientCredentials: true,
});
if (either?.subjectType === 'client') {
	// @ts-expect-error a client-only principal has no userId
	either.userId;
} else {
	either?.userId satisfies string | undefined;
}

// A resource opts in with a boolean.
createOAuthServer({
	auth,
	store,
	issuer,
	resources: { [issuer]: { scopes: ['read'], clientCredentials: true } },
});
