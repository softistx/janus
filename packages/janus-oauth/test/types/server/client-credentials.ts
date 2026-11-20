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
