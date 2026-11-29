import { describe, expect, test } from 'bun:test';
import { clavixRig, socialCode } from './clavix.fixtures';

const rig = clavixRig();

const nowSeconds = () => Math.floor(Date.now() / 1000);

describe('clavixProvider: the ID token checks of trustProviderMfa', () => {
	const claim = async (claims: Record<string, unknown>) => {
		rig.idp.claims = claims;
		return socialCode(rig.signIn({ trustProviderMfa: true }));
	};

	test('on: an azp that is not this client, or an iat in the future, is refused', async () => {
		expect(await claim({ azp: 'another-client' })).toBe('PROVIDER_ERROR');
		expect(await claim({ iat: nowSeconds() + 3600 })).toBe('PROVIDER_ERROR');
	});

	test('on: an RS256 ID token is refused before any key is fetched', async () => {
		rig.idp.signAs = 'RS256';
		expect(await socialCode(rig.signIn({ trustProviderMfa: true }))).toBe(
			'PROVIDER_ERROR',
		);
		expect(rig.callsTo('/jwks')).toHaveLength(0);
	});

	test('on: an azp that is this client passes', async () => {
		rig.idp.claims = { azp: 'clavix-client' };
		expect((await rig.signIn({ trustProviderMfa: true })).email).toBe(
			'ada@example.test',
		);
	});
});
