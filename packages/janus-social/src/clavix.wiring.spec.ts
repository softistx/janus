import { describe, expect, test } from 'bun:test';
import { clavixRig, ISSUER } from './clavix.fixtures';
import type { ClavixProviderOptions } from './options';

const rig = clavixRig();
const bad = (more: Record<string, unknown>) => () =>
	rig.provider(more as Partial<ClavixProviderOptions>);

describe('clavixProvider: wiring', () => {
	test('the issuer is https only', () => {
		expect(bad({ issuer: ISSUER.replace('https', 'http') })).toThrow(
			'clavixProvider: "issuer" must be an https URL',
		);
		expect(bad({ issuer: 'http://localhost:3000' })).toThrow(TypeError);
	});

	test('the redirect URI is https, or http on localhost', () => {
		expect(bad({ redirectUri: 'http://app.example.test/cb' })).toThrow(
			'must be an https URL (http only on localhost)',
		);
		expect(
			rig.provider({
				redirectUri: 'http://localhost:3000/auth/clavix/callback',
			}),
		).toBeDefined();
	});

	test('refuses the options it cannot use', () => {
		expect(bad({ clientId: '' })).toThrow(TypeError);
		expect(bad({ scopes: ['a b'] })).toThrow(TypeError);
		expect(bad({ trustProviderMfa: 'yes' })).toThrow(
			'"trustProviderMfa" must be a boolean',
		);
	});

	test('takes a secret file, never a secret', () => {
		expect(bad({ clientSecretFile: undefined })).toThrow(
			'"clientSecretFile" must be a non-empty string',
		);
	});

	test('reads the secret file once, when it is built', async () => {
		rig.writeSecret('  clavix-secret  \n\n');
		const built = rig.provider();
		rig.writeSecret('changed-after-wiring');
		await built.authorizationUrl({
			state: 'state-value-state-value-state-value-0123',
			nonce: 'nonce-value-nonce-value-nonce-value-0123',
			codeVerifier: 'verifier-value-verifier-value-verifier-value-0123',
			stepUp: null,
		});
		expect(rig.callsTo('/par')[0]?.form.get('client_secret')).toBe(
			'clavix-secret',
		);
	});
});
