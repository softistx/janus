/**
 * What the resource side of DPoP (RFC 9449 §7) accepts and refuses. Each `@ts-expect-error` is a mistake that
 * must not compile. Checked by `bun check`, never run.
 */

import {
	type OAuthAuthentication,
	type OAuthPrincipal,
	type OAuthRefusal,
	protectedResource,
} from '../../../src/index';
import { issuer, oauth } from '../setup';

declare const request: Request;
const options = { resource: 'https://api.example.test/mcp' };

// What compiles: the principal's key, both input shapes, and the refusal that names the challenge.
const principal: OAuthPrincipal | null = await oauth.authenticate(
	request,
	options,
);
const jkt: string | null | undefined = principal?.jkt;
await oauth.authenticate(
	{ method: 'GET', url: request.url, headers: request.headers },
	options,
);
const answer: OAuthAuthentication = await oauth.authenticateRequest(
	request,
	options,
);
if ('refused' in answer) {
	const scheme: 'Bearer' | 'DPoP' = answer.refused.scheme;
	const nonce: string | undefined = answer.refused.nonce;
	const refusal: OAuthRefusal = answer.refused;
	void [scheme, nonce, refusal];
} else {
	const key: string | null = answer.ok.jkt;
	void key;
}
const mcp = protectedResource({
	resource: options.resource,
	issuer,
	dpop: { algorithms: ['ES256', 'EdDSA'], required: true },
});
mcp.challengeHeader({ scheme: 'DPoP', error: 'use_dpop_nonce' });
void jkt;

// Refused: an algorithm the verifier cannot check.
protectedResource({
	resource: options.resource,
	issuer,
	// @ts-expect-error RS256 is not a DPoP algorithm of this package
	dpop: { algorithms: ['RS256'] },
});

// Refused: dpop without its algorithms.
protectedResource({
	resource: options.resource,
	issuer,
	// @ts-expect-error algorithms is required
	dpop: { required: true },
});

// Refused: an unknown challenge scheme or error.
// @ts-expect-error only Bearer and DPoP are schemes
mcp.challengeHeader({ scheme: 'Basic' });
// @ts-expect-error not an error a challenge names
mcp.challengeHeader({ error: 'invalid_scope' });

// Refused: the refusal is read-only, and the principal's key is not optional.
if ('refused' in answer) {
	// @ts-expect-error readonly
	answer.refused.error = 'x';
}
// @ts-expect-error jkt is a string or null, never undefined on a principal
const missing: string | null = principal?.jkt;
void missing;
