/** Real keys, real signatures and a server that answers a code exchange, for the ID token specs. */

import { expect } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { approved, FLOW } from '../../test/oidc-server';
import { type ExchangeFlow, redeem } from '../code-exchange';
import { clientAuth } from '../transport';
import type { IdTokenPolicy } from './id-token';
import { idTokenSteps } from './id-token-steps';
import {
	answer,
	DISCOVERY,
	ISSUER,
	JWKS,
	metadata,
	serversOver,
} from './server.fixtures';

export const CLIENT = 'client-1';
export const SECRET = 'SECRET-client-secret';
export const ACCESS = 'access-token-ABC123';

const rsa = (modulusLength: number) =>
	crypto.subtle.generateKey(
		{
			name: 'RSASSA-PKCS1-v1_5',
			modulusLength,
			publicExponent: new Uint8Array([1, 0, 1]),
			hash: 'SHA-256',
		},
		true,
		['sign', 'verify'],
	);
const ec = (namedCurve: string) =>
	crypto.subtle.generateKey({ name: 'ECDSA', namedCurve }, true, [
		'sign',
		'verify',
	]);

/** The signing keys by name; `weak` is an RSA key of 1024 bits, `rsa2` a second 2048-bit key. */
export const KEYS = {
	rsa: await rsa(2048),
	rsa2: await rsa(2048),
	weak: await rsa(1024),
	es256: await ec('P-256'),
	es384: await ec('P-384'),
	ed: await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']),
} as const;
export type KeyName = keyof typeof KEYS;

export const ALGORITHMS: Record<
	string,
	[KeyName, AlgorithmIdentifier | EcdsaParams]
> = {
	RS256: ['rsa', { name: 'RSASSA-PKCS1-v1_5' }],
	ES256: ['es256', { name: 'ECDSA', hash: 'SHA-256' }],
	ES384: ['es384', { name: 'ECDSA', hash: 'SHA-384' }],
	EdDSA: ['ed', { name: 'Ed25519' }],
};

const b64 = (input: string | ArrayBuffer): string =>
	Buffer.from(
		typeof input === 'string' ? input : new Uint8Array(input),
	).toString('base64url');

/** A JWT signed by `key` with `alg`'s parameters; `header` and `claims` are written as given. */
export async function sign(
	key: KeyName,
	params: AlgorithmIdentifier | EcdsaParams,
	header: Record<string, unknown>,
	claims: Record<string, unknown>,
): Promise<string> {
	const head = b64(JSON.stringify(header));
	const body = b64(JSON.stringify(claims));
	const signature = await crypto.subtle.sign(
		params,
		KEYS[key].privateKey,
		new TextEncoder().encode(`${head}.${body}`),
	);
	return `${head}.${body}.${b64(signature)}`;
}

/** The public JWK a key set publishes for `key` under `kid`. */
export async function publicJwk(key: KeyName, kid: string, alg: string) {
	const jwk = await crypto.subtle.exportKey('jwk', KEYS[key].publicKey);
	return { ...jwk, kid, alg, use: 'sig' };
}

/** What the next exchange's server answers. */
export interface Rig {
	/** Merged over the default claims; an `undefined` value removes one. */
	claims: Record<string, unknown>;
	/** The token's `alg` and the key that signs it. */
	alg: string;
	signWith: KeyName;
	kid: string;
	/** Replaces the whole ID token when set. */
	idToken: string | undefined;
	/** The JWKS: `[key, kid, alg]` triples. */
	published: Array<[KeyName, string, string]>;
	/** Replaces the whole key set (raw JWKs) when set. */
	jwks: Array<Record<string, unknown>> | undefined;
	/** Merged into the discovery document. */
	metadata: Record<string, unknown>;
	accessToken: string;
}

export function defaults(): Rig {
	return {
		claims: {},
		alg: 'RS256',
		signWith: 'rsa',
		kid: 'k1',
		idToken: undefined,
		published: [['rsa', 'k1', 'RS256']],
		jwks: undefined,
		metadata: {},
		accessToken: ACCESS,
	};
}

/** Epoch seconds the specs treat as now (set with `setSystemTime`). */
export const NOW = 1_800_000_000;

/** The claims of a healthy ID token, `over` merged on top (an `undefined` value removes one). */
export function baseClaims(over: Record<string, unknown> = {}) {
	const claims: Record<string, unknown> = {
		iss: ISSUER,
		sub: 'account-1',
		aud: CLIENT,
		iat: NOW,
		exp: NOW + 300,
		nonce: FLOW.nonce,
		...over,
	};
	for (const [name, value] of Object.entries(claims)) {
		if (value === undefined) delete claims[name];
	}
	return claims;
}

async function idTokenOf(rig: Rig): Promise<string> {
	if (rig.idToken !== undefined) return rig.idToken;
	const claims = baseClaims(rig.claims);
	const [, params] = ALGORITHMS[rig.alg] ?? [
		'rsa',
		{ name: 'RSASSA-PKCS1-v1_5' },
	];
	return sign(
		rig.signWith,
		params,
		{ alg: rig.alg, kid: rig.kid, typ: 'JWT' },
		claims,
	);
}

/** The connection server over a rig: discovery, key set and token endpoint. */
export async function connect(rig: Rig) {
	const { servers, calls } = serversOver({
		[DISCOVERY]: answer(
			metadata({ token_endpoint: `${ISSUER}/token`, ...rig.metadata }),
		),
		[JWKS]: async () =>
			answer({
				keys:
					rig.jwks ??
					(await Promise.all(
						rig.published.map(([key, kid, alg]) => publicJwk(key, kid, alg)),
					)),
			})(),
		[`${ISSUER}/token`]: async () =>
			answer({
				access_token: rig.accessToken,
				token_type: 'bearer',
				id_token: await idTokenOf(rig),
			})(),
	});
	return { connection: await servers({ issuer: ISSUER }), calls };
}

type Connection = Awaited<ReturnType<typeof connect>>['connection'];

/** Redeems a callback against a connection with the steps of `policy`; the flow's values default to {@link FLOW}. */
export function redeemOn(
	connection: Connection,
	policy: Partial<IdTokenPolicy> = {},
	flow: Omit<ExchangeFlow, 'callback'> & { callback?: URLSearchParams } = FLOW,
) {
	return redeem(
		{
			clientId: CLIENT,
			auth: clientAuth(SECRET, 'post'),
			redirectUri: 'https://app.example.test/callback',
			http: connection.http,
			server: connection.as,
			oidc: true,
			idToken: idTokenSteps(
				{ issuer: ISSUER, clientId: CLIENT, ...policy },
				connection.verifySignature,
			),
		},
		{ callback: approved(), ...flow },
	);
}

/** Runs one code exchange against the rig, through the connection server and the steps of `policy`. */
export async function exchange(rig: Rig, policy: Partial<IdTokenPolicy> = {}) {
	return redeemOn((await connect(rig)).connection, policy);
}

/** Expects the exchange to end `PROVIDER_ERROR`/`refused`; returns the check the failure names, if ours. */
export async function refusal(run: Promise<unknown>): Promise<string> {
	try {
		await run;
	} catch (error) {
		expect(error).toBeInstanceOf(SocialError);
		expect((error as SocialError).code).toBe('PROVIDER_ERROR');
		expect((error as SocialError).reason).toBe('refused');
		const cause = (
			error as { cause?: { check?: string; name?: string; code?: string } }
		).cause;
		return cause?.check ?? cause?.code ?? cause?.name ?? 'unknown';
	}
	throw new Error('expected the exchange to be refused');
}

/** The check a synchronous step refuses with, or `none` when it does not refuse. */
export function refusalOf(run: () => unknown): string {
	try {
		run();
	} catch (error) {
		expect(error).toBeInstanceOf(SocialError);
		return (error as { cause?: { check?: string } }).cause?.check ?? 'unknown';
	}
	return 'none';
}
