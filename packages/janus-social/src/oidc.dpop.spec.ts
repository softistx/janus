import { describe, expect, spyOn, test } from 'bun:test';
import type { Call } from '../test/fake-provider';
import { json } from '../test/fake-provider';
import { approved, FLOW, rejection } from '../test/oidc-server';
import type { oidcProvider } from './oidc';
import { HOST, ISSUER, proofOf, useSecuredFake } from './oidc.secured.fixtures';

const { fake, server, provider, callsTo, reasonOf } = useSecuredFake();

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
		// oauth4webapi names the key's algorithm, not the option.
		expect(proofOf(callsTo('/token')[0] as Call).header.alg).toBe('Ed25519');
	});

	test('uses a new key for each exchange', async () => {
		const once = provider({ dpop: true });
		await once.exchange({ callback: approved(), ...FLOW });
		await once.exchange({ callback: approved(), ...FLOW });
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

	test('refuses a Bearer answer to a DPoP request', async () => {
		fake.on(HOST, '/token', () =>
			json({ access_token: 'a', token_type: 'Bearer', expires_in: 300 }),
		);
		const error = await reasonOf(exchange({ dpop: true }));
		expect(error.message).toContain('the token response');
		expect(error.reason).toBe('refused');
	});

	test('does not retry a nonce challenge when dpop is off', async () => {
		fake.on(
			HOST,
			'/token',
			() =>
				new Response(JSON.stringify({ error: 'use_dpop_nonce' }), {
					status: 400,
					headers: { 'content-type': 'application/json', 'dpop-nonce': 'n' },
				}),
		);
		await reasonOf(exchange());
		expect(callsTo('/token')).toHaveLength(1);
	});

	test('a runtime that cannot make the key throws a TypeError naming the algorithm', async () => {
		const spy = spyOn(crypto.subtle, 'generateKey').mockRejectedValueOnce(
			new DOMException('', 'NotSupportedError'),
		);
		try {
			const error = await rejection(exchange({ dpop: { algorithm: 'EdDSA' } }));
			expect(error).toBeInstanceOf(TypeError);
			expect((error as TypeError).message).toContain('"EdDSA"');
		} finally {
			spy.mockRestore();
		}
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
