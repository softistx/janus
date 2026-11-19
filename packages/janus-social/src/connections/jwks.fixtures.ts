/** Two signing keys, a signed token response, and a server that publishes the keys it is told to. */

import * as oauth from 'oauth4webapi';
import { answer, DISCOVERY, ISSUER, JWKS, metadata } from '../../test/issuer';
import { signWith } from '../../test/jwt';

const generate = () =>
	crypto.subtle.generateKey(
		{
			name: 'RSASSA-PKCS1-v1_5',
			modulusLength: 2048,
			publicExponent: new Uint8Array([1, 0, 1]),
			hash: 'SHA-256',
		},
		true,
		['sign', 'verify'],
	);

const keys = { k1: await generate(), k2: await generate() } as const;
export type Kid = keyof typeof keys;

/** A token response (what the token endpoint answers) whose ID token `kid` signed. */
export async function tokenResponse(kid: Kid): Promise<Response> {
	const now = Math.floor(Date.now() / 1000);
	const idToken = await signWith(
		keys[kid].privateKey,
		'RSASSA-PKCS1-v1_5',
		{ alg: 'RS256', kid, typ: 'JWT' },
		{
			iss: ISSUER,
			sub: 'account-1',
			aud: 'client-1',
			iat: now,
			exp: now + 7200,
		},
	);
	return new Response(
		JSON.stringify({
			access_token: 'access-1',
			token_type: 'bearer',
			id_token: idToken,
		}),
		{ headers: { 'content-type': 'application/json' } },
	);
}

/** Runs the response through oauth4webapi, as the code exchange does, and returns it as the signature ref. */
export async function processed(
	as: oauth.AuthorizationServer,
	kid: Kid,
): Promise<Response> {
	const response = await tokenResponse(kid);
	await oauth.processAuthorizationCodeResponse(
		as,
		{ client_id: 'client-1' },
		response,
		{ expectedNonce: oauth.expectNoNonce, requireIdToken: true },
	);
	return response;
}

/** Discovery plus a `/jwks` that publishes `published` (change it to rotate). */
export function keyServer() {
	const server = { published: ['k1'] as Kid[] };
	return {
		server,
		table: {
			[DISCOVERY]: answer(metadata()),
			[JWKS]: async () =>
				answer({
					keys: await Promise.all(
						server.published.map(async (kid) => ({
							...(await crypto.subtle.exportKey('jwk', keys[kid].publicKey)),
							kid,
							alg: 'RS256',
							use: 'sig',
						})),
					),
				})(),
		},
	};
}
