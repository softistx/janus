import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { type Call, json, startFake } from '../test/fake-provider';
import { approved, FLOW, rejection, serveOidc } from '../test/oidc-server';
import { oidcProvider } from './oidc';
import { oidcStepUp } from './oidc-step-up';

const HOST = 'par.idp.test';
const ISSUER = `https://${HOST}`;
const credentials = {
	clientId: 'client-1',
	clientSecret: 'secret-1',
	redirectUri: 'https://app.example.test/callback',
};

const fake = startFake();
afterAll(() => fake.close());

/** How the fixture server behaves, reset before each case. */
const server = {
	metadata: {} as Record<string, unknown>,
	/** Nonces the token endpoint demands, one per refused proof. */
	nonces: [] as string[],
	push: undefined as Response | undefined,
};

interface ProofPart {
	typ?: string;
	alg?: string;
	jwk?: Record<string, unknown>;
	htm?: string;
	htu?: string;
	jti?: string;
	iat?: number;
	nonce?: string;
}

function proofOf(call: Call) {
	const [head = '', body = ''] = (call.headers.get('dpop') ?? '').split('.');
	const read = (part: string) =>
		JSON.parse(Buffer.from(part, 'base64url').toString()) as ProofPart;
	return { header: read(head), payload: read(body) };
}

beforeEach(() => {
	fake.calls.length = 0;
	server.metadata = {};
	server.nonces = [];
	server.push = undefined;
	serveOidc(fake, {
		host: HOST,
		issuer: ISSUER,
		clientId: 'client-1',
		get metadata() {
			return server.metadata;
		},
		beforeToken: (call) => {
			if (!call.headers.has('dpop')) return undefined;
			const seen = proofOf(call).payload.nonce;
			const wanted = server.nonces[0];
			if (wanted === undefined || seen === wanted) return undefined;
			return new Response(JSON.stringify({ error: 'use_dpop_nonce' }), {
				status: 400,
				headers: {
					'content-type': 'application/json',
					'dpop-nonce': wanted,
				},
			});
		},
	});
	fake.on(HOST, '/par', () =>
		server.push !== undefined
			? server.push.clone()
			: json({ request_uri: 'urn:par:abc', expires_in: 60 }, 201),
	);
});

const pushing = { pushed_authorization_request_endpoint: `${ISSUER}/par` };
const provider = (more: Partial<Parameters<typeof oidcProvider>[0]> = {}) =>
	oidcProvider({ ...credentials, issuer: ISSUER, fetch: fake.fetch, ...more });
const callsTo = (path: string) => fake.calls.filter((c) => c.path === path);

async function reasonOf(run: Promise<unknown>) {
	const error = await rejection(run);
	expect(error).toBeInstanceOf(SocialError);
	expect((error as SocialError).code).toBe('PROVIDER_ERROR');
	return error as SocialError;
}

describe('pushed authorization requests', () => {
	test('leaves the URL as it was when the server does not require a push', async () => {
		server.metadata = pushing;
		const url = await provider().authorizationUrl(FLOW);
		expect(url.searchParams.get('state')).toBe(FLOW.state);
		expect(callsTo('/par')).toHaveLength(0);
	});

	test('pushes when discovery requires it, and the URL carries only client_id and request_uri', async () => {
		server.metadata = {
			...pushing,
			require_pushed_authorization_requests: true,
		};
		const url = await provider().authorizationUrl(FLOW);
		expect(url.origin + url.pathname).toBe(`${ISSUER}/authorize`);
		expect([...url.searchParams.keys()].sort()).toEqual([
			'client_id',
			'request_uri',
		]);
		expect(url.searchParams.get('request_uri')).toBe('urn:par:abc');
		const [call] = callsTo('/par');
		expect(call?.method).toBe('POST');
		expect(call?.form.get('state')).toBe(FLOW.state);
		expect(call?.form.get('nonce')).toBe(FLOW.nonce);
		expect(call?.form.get('code_challenge_method')).toBe('S256');
		expect(call?.form.get('redirect_uri')).toBe(credentials.redirectUri);
		expect(call?.form.get('scope')).toBe('openid email profile');
		expect(call?.form.get('client_secret')).toBe('secret-1');
	});

	test("'always' pushes although the server does not require it", async () => {
		server.metadata = pushing;
		const url = await provider({
			pushedAuthorization: 'always',
		}).authorizationUrl(FLOW);
		expect(url.searchParams.get('request_uri')).toBe('urn:par:abc');
	});

	test("'always' with no endpoint in discovery is a PROVIDER_ERROR", async () => {
		const error = await reasonOf(
			provider({ pushedAuthorization: 'always' }).authorizationUrl(FLOW),
		);
		expect(error.message).toContain('the pushed authorization request');
	});

	test('a server that requires a push and lists no endpoint is a PROVIDER_ERROR', async () => {
		server.metadata = { require_pushed_authorization_requests: true };
		await reasonOf(provider().authorizationUrl(FLOW));
	});

	test('a refused push is a PROVIDER_ERROR that leaks nothing', async () => {
		server.metadata = pushing;
		server.push = json(
			{ error: 'invalid_request', error_description: 'secret-1 good-code' },
			400,
		);
		const error = await reasonOf(
			provider({ pushedAuthorization: 'always' }).authorizationUrl(FLOW),
		);
		expect(error.message).toContain('the pushed authorization request');
		expect(error.reason).toBe('refused');
		const shown = `${error.message} ${JSON.stringify(error.cause)}`;
		expect(shown).not.toContain('secret-1');
		expect(shown).not.toContain(FLOW.codeVerifier);
	});

	test('an answer with no request_uri is refused', async () => {
		server.metadata = pushing;
		server.push = json({ expires_in: 60 }, 201);
		await reasonOf(
			provider({ pushedAuthorization: 'always' }).authorizationUrl(FLOW),
		);
	});

	test('pushes the step-up parameters too', async () => {
		server.metadata = {
			...pushing,
			require_pushed_authorization_requests: true,
		};
		const url = await oidcStepUp({
			...credentials,
			issuer: ISSUER,
			fetch: fake.fetch,
			acrValues: ['urn:mfa'],
			maxAge: 300,
		}).authorizationUrl(FLOW);
		expect([...url.searchParams.keys()].sort()).toEqual([
			'client_id',
			'request_uri',
		]);
		const [call] = callsTo('/par');
		expect(call?.form.get('acr_values')).toBe('urn:mfa');
		expect(call?.form.get('max_age')).toBe('300');
	});

	test('rejects an unknown mode at wiring', () => {
		expect(() =>
			provider({ pushedAuthorization: 'sometimes' as 'auto' }),
		).toThrow(/"pushedAuthorization" must be 'auto' or 'always'/);
	});
});

describe('DPoP', () => {
	const exchange = (more: Partial<Parameters<typeof oidcProvider>[0]> = {}) =>
		provider(more).exchange({ callback: approved(), ...FLOW });

	test('sends no proof unless asked to', async () => {
		await exchange();
		expect(callsTo('/token')[0]?.headers.has('dpop')).toBe(false);
	});

	test('sends an ES256 proof for the token endpoint with dpop: true', async () => {
		await exchange({ dpop: true });
		const [call] = callsTo('/token');
		const { header, payload } = proofOf(call as Call);
		expect(header.typ).toBe('dpop+jwt');
		expect(header.alg).toBe('ES256');
		expect(header.jwk).toBeDefined();
		expect(header.jwk).not.toHaveProperty('d');
		expect(payload.htm).toBe('POST');
		expect(payload.htu).toBe(`${ISSUER}/token`);
		expect(typeof payload.jti).toBe('string');
		expect(typeof payload.iat).toBe('number');
	});

	test('signs with an Ed25519 key when asked for EdDSA', async () => {
		await exchange({ dpop: { algorithm: 'EdDSA' } });
		expect(proofOf(callsTo('/token')[0] as Call).header.alg).toBe('Ed25519'); // oauth4webapi names the key's algorithm;
	});

	test('uses a new key for each exchange', async () => {
		await exchange({ dpop: true });
		await exchange({ dpop: true });
		const [a, b] = callsTo('/token').map((c) => proofOf(c).header.jwk);
		expect(a).not.toEqual(b);
	});

	test('retries once with the nonce the server asks for', async () => {
		server.nonces = ['nonce-from-server'];
		const identity = await exchange({ dpop: true });
		expect(identity.accountId).toBe('account-1');
		const tokens = callsTo('/token');
		expect(tokens).toHaveLength(2);
		expect(proofOf(tokens[0] as Call).payload.nonce).toBeUndefined();
		expect(proofOf(tokens[1] as Call).payload.nonce).toBe('nonce-from-server');
	});

	test('a second nonce refusal is a PROVIDER_ERROR, with no third attempt', async () => {
		server.nonces = ['wanted-nonce'];
		fake.on(
			HOST,
			'/token',
			() =>
				new Response(JSON.stringify({ error: 'use_dpop_nonce' }), {
					status: 400,
					headers: {
						'content-type': 'application/json',
						'dpop-nonce': 'another-nonce',
					},
				}),
		);
		const error = await reasonOf(exchange({ dpop: true }));
		expect(error.message).toContain('the token response');
		expect(callsTo('/token')).toHaveLength(2);
		const shown = `${error.message} ${JSON.stringify(error.cause)}`;
		expect(shown).not.toContain('secret-1');
		expect(shown).not.toContain('good-code');
	});

	test('rejects a bad dpop option at wiring', () => {
		expect(() => provider({ dpop: false as unknown as true })).toThrow(
			/"dpop" must be true or/,
		);
		expect(() => provider({ dpop: { algorithm: 'RS256' as 'ES256' } })).toThrow(
			/"dpop" must be true or/,
		);
	});
});
