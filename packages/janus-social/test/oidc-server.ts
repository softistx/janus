/** An OpenID Connect server on the fake: discovery, JWKS and a token endpoint. */

import { type Call, type Fake, type Handler, json } from './fake-provider';
import { signWith } from './jwt';

/** The values the core derives for a flow (and no step-up), fixed for the specs. */
export const FLOW = {
	state: 'state-value-state-value-state-value-0123',
	nonce: 'nonce-value-nonce-value-nonce-value-0123',
	codeVerifier: 'verifier-value-verifier-value-verifier-value-0123',
	stepUp: null,
} as const;

/** The callback a visitor comes back with after approving. */
export function approved(code = 'good-code'): URLSearchParams {
	return new URLSearchParams({ code, state: FLOW.state });
}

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

/** Signing keys by index: each tenant of a spec publishes and signs with its own. */
const keys = await Promise.all([
	generate(),
	generate(),
	generate(),
	generate(),
]);
const key = keys[0] ?? (await generate());
/** A key no `/jwks` publishes: a token it signs is a forgery. */
const stranger = await generate();

const generateEc = () =>
	crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
		'sign',
		'verify',
	]);
/** The ES256 key a server that signs with `ES256` publishes, and one it does not. */
const ecKey = await generateEc();
const ecStranger = await generateEc();

/** The signature algorithm of a server's ID tokens. */
export type SigningAlgorithm = 'RS256' | 'ES256';

/** Which key signs an ID token: the published one or the stranger. */
export type Signer = 'published' | 'stranger';

/** An RS256 JWT with `claims`, signed by the fixture key (`/jwks` publishes it). */
export function signJwt(
	claims: Record<string, unknown>,
	signer: Signer = 'published',
	index = 0,
	algorithm: SigningAlgorithm = 'RS256',
): Promise<string> {
	const header = { alg: algorithm, kid: 'k1', typ: 'JWT' };
	if (algorithm === 'ES256') {
		const own = signer === 'published' ? ecKey : ecStranger;
		return signWith(
			own.privateKey,
			{ name: 'ECDSA', hash: 'SHA-256' },
			header,
			claims,
		);
	}
	return signWith(
		(signer === 'published' ? (keys[index] ?? key) : stranger).privateKey,
		'RSASSA-PKCS1-v1_5',
		header,
		claims,
	);
}

/** What a spec tunes on the server it started. */
export interface OidcServer {
	/** Merged over the default claims (a `undefined` value removes one). */
	claims: Record<string, unknown>;
	/** Signs the next ID tokens with this algorithm instead of the server's (a mismatch with its published keys). */
	signAs: SigningAlgorithm | undefined;
	/** Replaces the token response body when set. */
	tokenResponse: Record<string, unknown> | undefined;
	/** Replaces the whole token answer when set. */
	tokenAnswer: Response | undefined;
	/** The key that signs the ID token; `'stranger'` forges it. */
	signer: Signer;
	/** Merged over `{ sub }` in the userinfo answer (a `undefined` value removes one). */
	userinfo: Record<string, unknown>;
	/** Replaces the whole userinfo answer when set. */
	userinfoAnswer: Response | undefined;
}

export interface OidcServerOptions {
	readonly host: string;
	/** The `iss` of the ID tokens and the discovery document. */
	readonly issuer: string;
	readonly clientId: string;
	/** `false` for a server with no discovery document (Microsoft). */
	readonly discovery?: boolean;
	/** The token endpoint's path (the first is the one discovery names); `/token` when absent. */
	readonly tokenPath?: string | readonly string[];
	/** Advertise RFC 9207 `authorization_response_iss_parameter_supported`. */
	readonly issParameter?: boolean;
	/** The algorithm the ID tokens are signed with and the keys published for; `RS256` when absent. */
	readonly algorithm?: SigningAlgorithm;
	/** Which of the fixture signing keys this issuer publishes and signs with (0 to 3); 0 when absent. */
	readonly keyIndex?: number;
	/** Merged into the discovery document (a PAR endpoint, `require_pushed_authorization_requests`). */
	readonly metadata?: Record<string, unknown>;
	/** Serve `/userinfo` and name it in the discovery document. */
	readonly userinfo?: boolean;
	/** Runs before the token endpoint answers; a Response replaces the answer. */
	readonly beforeToken?: (call: Call) => Response | undefined;
}

/** Routes an OpenID Connect server for `options.host` on the fake; call it once per issuer to serve several. */
export function serveOidc(fake: Fake, options: OidcServerOptions): OidcServer {
	const { host, issuer, clientId } = options;
	const tokenPaths = [options.tokenPath ?? '/token'].flat();
	const tokenPath = tokenPaths[0] ?? '/token';
	const server: OidcServer = {
		claims: {},
		signAs: undefined,
		tokenResponse: undefined,
		tokenAnswer: undefined,
		signer: 'published',
		userinfo: {},
		userinfoAnswer: undefined,
	};
	if (options.discovery !== false) {
		fake.on(host, '/.well-known/openid-configuration', () =>
			json({
				issuer,
				authorization_endpoint: `https://${host}/authorize`,
				token_endpoint: `https://${host}${tokenPath}`,
				jwks_uri: `https://${host}/jwks`,
				id_token_signing_alg_values_supported: [options.algorithm ?? 'RS256'],
				...(options.userinfo === true
					? { userinfo_endpoint: `https://${host}/userinfo` }
					: {}),
				...(options.issParameter === true
					? { authorization_response_iss_parameter_supported: true }
					: {}),
				...options.metadata,
				token_endpoint_auth_methods_supported: [
					'client_secret_post',
					'client_secret_basic',
				],
			}),
		);
	}
	fake.on(host, '/jwks', async () => {
		const algorithm = options.algorithm ?? 'RS256';
		const own =
			algorithm === 'ES256' ? ecKey : (keys[options.keyIndex ?? 0] ?? key);
		const jwk = await crypto.subtle.exportKey('jwk', own.publicKey);
		return json({ keys: [{ ...jwk, kid: 'k1', alg: algorithm, use: 'sig' }] });
	});
	const token: Handler = async (call) => {
		const early = options.beforeToken?.(call);
		if (early !== undefined) return early;
		if (server.tokenAnswer !== undefined) return server.tokenAnswer;
		if (call.form.get('code') !== 'good-code') {
			return json({ error: 'invalid_grant' }, 400);
		}
		const now = Math.floor(Date.now() / 1000);
		const claims: Record<string, unknown> = {
			iss: issuer,
			sub: 'account-1',
			aud: clientId,
			iat: now,
			exp: now + 300,
			nonce: FLOW.nonce,
			email: 'ada@example.test',
			email_verified: true,
			name: 'Ada Lovelace',
			picture: 'https://pictures.example.test/ada.png',
			...server.claims,
		};
		for (const [name, value] of Object.entries(claims)) {
			if (value === undefined) delete claims[name];
		}
		return json(
			server.tokenResponse ?? {
				access_token: 'access-token-1',
				token_type: call.headers.has('dpop') ? 'DPoP' : 'Bearer',
				expires_in: 300,
				id_token: await signJwt(
					claims,
					server.signer,
					options.keyIndex ?? 0,
					server.signAs ?? options.algorithm,
				),
			},
		);
	};
	if (options.userinfo === true) {
		fake.on(host, '/userinfo', (call) => {
			if (server.userinfoAnswer !== undefined) return server.userinfoAnswer;
			if (call.headers.get('authorization') !== 'Bearer access-token-1') {
				return json({ error: 'invalid_token' }, 401);
			}
			const body: Record<string, unknown> = {
				sub: server.claims['sub'] ?? 'account-1',
				...server.userinfo,
			};
			for (const [name, value] of Object.entries(body)) {
				if (value === undefined) delete body[name];
			}
			return json(body);
		});
	}
	for (const path of tokenPaths) fake.on(host, path, token);
	return server;
}

/** What a promise rejected with; fails the spec when it resolved. */
export async function rejection(run: Promise<unknown>): Promise<unknown> {
	try {
		await run;
	} catch (error) {
		return error;
	}
	throw new Error('expected the call to reject');
}
