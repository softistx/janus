import { describe, expect, test } from 'bun:test';
import type { SocialError } from '@softistx/janus';
import { rejection } from '../test/oidc-server';
import { clavixRig, ISSUER, proofOf } from './clavix.fixtures';

const rig = clavixRig();

describe('clavixProvider: DPoP', () => {
	test('the token request carries an ES256 proof for POST on the token endpoint', async () => {
		await rig.signIn();
		const { header, payload } = proofOf(rig.callsTo('/token')[0]);
		expect(header['typ']).toBe('dpop+jwt');
		expect(header['alg']).toBe('ES256');
		expect(header['jwk']).not.toHaveProperty('d');
		expect(payload['htm']).toBe('POST');
		expect(payload['htu']).toBe(`${ISSUER}/token`);
	});

	test('retries once with the nonce the server asks for', async () => {
		rig.nonces = ['server-nonce'];
		expect((await rig.signIn()).accountId).toBe('account-1');
		const tokens = rig.callsTo('/token');
		expect(tokens).toHaveLength(2);
		for (const call of tokens) {
			const { payload } = proofOf(call);
			expect(payload['htm']).toBe('POST');
			expect(payload['htu']).toBe(`${ISSUER}/token`);
		}
		expect(proofOf(tokens[0]).payload['nonce']).toBeUndefined();
		expect(proofOf(tokens[1]).payload['nonce']).toBe('server-nonce');
	});

	test('a Bearer answer to the DPoP request is refused', async () => {
		rig.idp.tokenResponse = {
			access_token: 'a',
			token_type: 'Bearer',
			expires_in: 300,
		};
		const error = await rejection(rig.signIn());
		expect((error as SocialError).code).toBe('PROVIDER_ERROR');
	});
});
