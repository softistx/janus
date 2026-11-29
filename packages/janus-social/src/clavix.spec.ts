import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from 'bun:test';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	type FederatedAmr,
	SocialError,
	type SocialIdentity,
} from '@softistx/janus';
import { type Call, json, startFake } from '../test/fake-provider';
import {
	approved,
	FLOW,
	type OidcServer,
	rejection,
	serveOidc,
} from '../test/oidc-server';
import { clavixProvider } from './clavix';
import type { ClavixProviderOptions } from './options';

const HOST = 'acme.clavix.test';
const ISSUER = `https://${HOST}`;

const fake = startFake();
const dir = mkdtempSync(join(tmpdir(), 'clavix-spec-'));
const secretFile = join(dir, 'secret');
afterAll(() => {
	fake.close();
	rmSync(dir, { recursive: true, force: true });
});

let idp: OidcServer;
let nonces: string[];
beforeAll(() => writeSecret('clavix-secret\n', 0o600));
beforeEach(() => {
	fake.calls.length = 0;
	nonces = [];
	idp = serveOidc(fake, {
		host: HOST,
		issuer: ISSUER,
		clientId: 'clavix-client',
		metadata: {
			pushed_authorization_request_endpoint: `${ISSUER}/par`,
			require_pushed_authorization_requests: true,
		},
		beforeToken: (call) => {
			const wanted = nonces[0];
			if (wanted === undefined || proofNonce(call) === wanted) return undefined;
			return new Response(JSON.stringify({ error: 'use_dpop_nonce' }), {
				status: 400,
				headers: { 'content-type': 'application/json', 'dpop-nonce': wanted },
			});
		},
	});
	fake.on(HOST, '/par', () =>
		json({ request_uri: 'urn:par:clavix', expires_in: 60 }, 201),
	);
});

/**
 * What the core records for the identity under the mapping: `fed` plus each
 * mapped `acr` and `amr` value (the core's own spec covers its application).
 */
function methodsOf(
	mapping: FederatedAmr | undefined,
	identity: Pick<SocialIdentity, 'acr' | 'amr'>,
): string[] {
	const granted = new Set(['fed']);
	const add = (methods: readonly string[] | undefined) => {
		for (const method of methods ?? []) granted.add(method);
	};
	if (mapping === undefined) return [...granted];
	if (identity.acr !== undefined) add(mapping.acr?.[identity.acr]);
	for (const value of identity.amr ?? []) add(mapping.amr?.[value]);
	return [...granted];
}

function writeSecret(content: string, mode: number): void {
	writeFileSync(secretFile, content);
	chmodSync(secretFile, mode);
}

function proofNonce(call: Call): string | undefined {
	const body = (call.headers.get('dpop') ?? '').split('.')[1] ?? '';
	if (body === '') return undefined;
	return (
		JSON.parse(Buffer.from(body, 'base64url').toString()) as { nonce?: string }
	).nonce;
}

const provider = (more: Partial<ClavixProviderOptions> = {}) =>
	clavixProvider({
		issuer: ISSUER,
		clientId: 'clavix-client',
		clientSecretFile: secretFile,
		redirectUri: 'https://app.example.test/auth/clavix/callback',
		fetch: fake.fetch,
		...more,
	});

const signIn = (more: Partial<ClavixProviderOptions> = {}) =>
	provider(more).exchange({ callback: approved(), ...FLOW });

const callsTo = (path: string) => fake.calls.filter((c) => c.path === path);

describe('clavixProvider', () => {
	describe('pushed authorization requests', () => {
		test('always pushes, and the visitor URL carries only client_id and request_uri', async () => {
			const url = await provider().authorizationUrl(FLOW);
			expect([...url.searchParams.keys()].sort()).toEqual([
				'client_id',
				'request_uri',
			]);
			expect(url.searchParams.get('request_uri')).toBe('urn:par:clavix');
			const [push] = callsTo('/par');
			expect(push?.form.get('scope')).toBe('openid email profile');
			expect(push?.form.get('code_challenge_method')).toBe('S256');
			expect(push?.form.get('client_secret')).toBe('clavix-secret');
		});

		test('pushes even when discovery does not say it is required', async () => {
			idp = serveOidc(fake, {
				host: HOST,
				issuer: ISSUER,
				clientId: 'clavix-client',
				metadata: {
					pushed_authorization_request_endpoint: `${ISSUER}/par`,
					require_pushed_authorization_requests: false,
				},
			});
			await provider().authorizationUrl(FLOW);
			expect(callsTo('/par')).toHaveLength(1);
		});

		test('a server with no PAR endpoint is a PROVIDER_ERROR', async () => {
			serveOidc(fake, {
				host: HOST,
				issuer: ISSUER,
				clientId: 'clavix-client',
			});
			const error = await rejection(provider().authorizationUrl(FLOW));
			expect((error as SocialError).code).toBe('PROVIDER_ERROR');
		});

		test('scopes add openid and replace the default', async () => {
			await provider({ scopes: ['email'] }).authorizationUrl(FLOW);
			expect(callsTo('/par')[0]?.form.get('scope')).toBe('openid email');
		});
	});

	describe('DPoP', () => {
		test('the token request carries an ES256 proof for the token endpoint', async () => {
			await signIn();
			const [token] = callsTo('/token');
			const proof = token?.headers.get('dpop') ?? '';
			const [head = '', body = ''] = proof.split('.');
			const header = JSON.parse(Buffer.from(head, 'base64url').toString());
			const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
			expect(header.typ).toBe('dpop+jwt');
			expect(header.alg).toBe('ES256');
			expect(header.jwk).not.toHaveProperty('d');
			expect(payload.htu).toBe(`${ISSUER}/token`);
		});

		test('retries once with the nonce the server asks for', async () => {
			nonces = ['server-nonce'];
			expect((await signIn()).accountId).toBe('account-1');
			const tokens = callsTo('/token');
			expect(tokens).toHaveLength(2);
			expect(proofNonce(tokens[0] as Call)).toBeUndefined();
			expect(proofNonce(tokens[1] as Call)).toBe('server-nonce');
		});

		test('a Bearer answer to the DPoP request is refused', async () => {
			idp.tokenResponse = {
				access_token: 'a',
				token_type: 'Bearer',
				expires_in: 300,
			};
			const error = await rejection(signIn());
			expect((error as SocialError).code).toBe('PROVIDER_ERROR');
		});
	});

	describe('the e-mail', () => {
		test('a verified e-mail is the identity', async () => {
			const identity = await signIn();
			expect(identity).toMatchObject({
				accountId: 'account-1',
				email: 'ada@example.test',
				emailVerified: true,
			});
		});

		test.each([
			[{ email_verified: false }],
			[{ email_verified: undefined }],
			[{ email_verified: 'yes' }],
		])('an unverified e-mail (%o) refuses the sign-in', async (claims) => {
			idp.claims = claims;
			const error = await rejection(signIn());
			expect(error).toBeInstanceOf(SocialError);
			expect((error as SocialError).code).toBe('PROVIDER_ERROR');
			expect((error as SocialError).message).not.toContain('ada@example.test');
		});

		test('no e-mail claim at all signs in with a null e-mail', async () => {
			idp.claims = { email: undefined, email_verified: undefined };
			const identity = await signIn();
			expect(identity.email).toBeNull();
			expect(identity.emailVerified).toBe(false);
		});
	});

	describe('wiring', () => {
		const bad = (more: Record<string, unknown>) => () =>
			provider(more as Partial<ClavixProviderOptions>);

		test('the issuer is https only', () => {
			expect(bad({ issuer: 'http://acme.clavix.test' })).toThrow(
				'clavixProvider: "issuer" must be an https URL',
			);
			expect(bad({ issuer: 'http://localhost:3000' })).toThrow(TypeError);
		});

		test('the redirect URI is https, or http on localhost', () => {
			expect(bad({ redirectUri: 'http://app.example.test/cb' })).toThrow(
				'must be an https URL (http only on localhost)',
			);
			expect(
				provider({ redirectUri: 'http://localhost:3000/auth/clavix/callback' }),
			).toBeDefined();
		});

		test('refuses the options it cannot use', () => {
			expect(bad({ clientId: '' })).toThrow(TypeError);
			expect(bad({ scopes: ['a b'] })).toThrow(TypeError);
			expect(bad({ trustProviderMfa: 'yes' })).toThrow(
				'"trustProviderMfa" must be a boolean',
			);
		});

		test('takes no clientSecret, only a file', () => {
			expect(bad({ clientSecretFile: undefined })).toThrow(
				'"clientSecretFile" must be a non-empty string',
			);
		});
	});

	describe('the secret file', () => {
		test('is read once, trimmed, and sent as the client secret', async () => {
			writeSecret('  clavix-secret  \n\n', 0o600);
			const built = provider();
			writeSecret('changed-after-wiring', 0o600);
			await built.authorizationUrl(FLOW);
			expect(callsTo('/par')[0]?.form.get('client_secret')).toBe(
				'clavix-secret',
			);
			writeSecret('clavix-secret\n', 0o600);
		});

		test('refuses a file others can read, naming the option and not the content', () => {
			writeSecret('super-secret-value', 0o644);
			try {
				provider();
				throw new Error('should have thrown');
			} catch (error) {
				expect(error).toBeInstanceOf(TypeError);
				const { message } = error as TypeError;
				expect(message).toContain(
					'"clientSecretFile" must be readable by its owner only',
				);
				expect(message).not.toContain('super-secret-value');
			} finally {
				writeSecret('clavix-secret\n', 0o600);
			}
		});

		test('refuses a missing file, a directory and an empty file', () => {
			expect(() => provider({ clientSecretFile: join(dir, 'absent') })).toThrow(
				'"clientSecretFile" must name a file that can be read',
			);
			expect(() => provider({ clientSecretFile: dir })).toThrow(
				'"clientSecretFile" must name a regular file',
			);
			writeSecret(' \n', 0o600);
			try {
				expect(() => provider()).toThrow('must name a file that is not empty');
			} finally {
				writeSecret('clavix-secret\n', 0o600);
			}
		});
	});

	describe('trustProviderMfa', () => {
		const session = async (
			claims: Record<string, unknown>,
			more: Partial<ClavixProviderOptions> = {},
		) => {
			idp.claims = claims;
			const built = provider(more);
			const identity = await built.exchange({ callback: approved(), ...FLOW });
			return methodsOf(built.federatedAmr, identity);
		};

		test('off by default: a second factor in the ID token grants nothing', async () => {
			expect(provider().federatedAmr).toBeUndefined();
			expect(
				await session({ acr: 'urn:clavix:acr:mfa', amr: ['mfa'] }),
			).toEqual(['fed']);
		});

		test('on: the mfa acr records mfa', async () => {
			expect(
				await session(
					{ acr: 'urn:clavix:acr:mfa' },
					{ trustProviderMfa: true },
				),
			).toEqual(['fed', 'mfa']);
		});

		test('on: an amr of mfa records mfa', async () => {
			expect(
				await session({ amr: ['pwd', 'mfa'] }, { trustProviderMfa: true }),
			).toContain('mfa');
		});

		test('on: a user-verified passkey (phr) records mfa, hwk and user', async () => {
			expect(await session({ acr: 'phr' }, { trustProviderMfa: true })).toEqual(
				expect.arrayContaining(['fed', 'mfa', 'hwk', 'user']),
			);
		});

		test('on: a first factor alone grants nothing', async () => {
			expect(
				await session(
					{ acr: 'urn:clavix:acr:1fa', amr: ['otp'] },
					{ trustProviderMfa: true },
				),
			).toEqual(['fed']);
			expect(await session({}, { trustProviderMfa: true })).toEqual(['fed']);
		});

		test('false is off', () => {
			expect(
				provider({ trustProviderMfa: false }).federatedAmr,
			).toBeUndefined();
		});
	});

	test('supports a flow step-up and reports the ID token acr', async () => {
		const built = provider();
		expect(built.supportsStepUp).toBe(true);
		idp.claims = { acr: 'urn:clavix:acr:mfa', auth_time: 1_700_000_000 };
		const identity = await built.exchange({ callback: approved(), ...FLOW });
		expect(identity.acr).toBe('urn:clavix:acr:mfa');
	});
});
