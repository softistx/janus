import { describe, expect, test } from 'bun:test';
import { challenge, credentialOf, rp, verifier } from '../../test/fixtures';
import { AAGUID, ORIGIN, RP_ID, softwareAuthenticator } from '.';

describe('@softistx/janus-passkeys/testing', () => {
	test('a registration it produces is accepted by the verifier', async () => {
		const device = await softwareAuthenticator();
		const response = await device.register({ challenge });
		const result = await verifier.verifyRegistration({
			rp,
			response,
			expectedChallenge: challenge,
		});
		expect(result).toMatchObject({
			ok: true,
			credentialId: device.credentialId,
			publicKey: device.publicKey,
			aaguid: AAGUID,
		});
	});

	test('an assertion it produces is accepted against the registered key', async () => {
		const { authenticator, credential } = await credentialOf(1);
		const response = await authenticator.assert({ challenge, counter: 5 });
		const result = await verifier.verifyAuthentication({
			rp,
			response,
			expectedChallenge: challenge,
			credential,
		});
		expect(result).toMatchObject({ ok: true, counter: 5 });
	});

	test('the knobs turn each refusal', async () => {
		const device = await softwareAuthenticator();
		const refused = async (knob: Record<string, unknown>) => {
			const result = await verifier.verifyRegistration({
				rp: { ...rp, userVerification: 'required' },
				response: await device.register({ challenge, ...knob }),
				expectedChallenge: challenge,
			});
			return result.ok ? 'ok' : result.reason;
		};
		expect(await refused({ origin: 'https://evil.example' })).toBe('origin');
		expect(await refused({ rpId: 'evil.example' })).toBe('rpId');
		expect(await refused({ userVerified: false })).toBe('userVerification');
	});

	test('the defaults name the relying party the specs use', () => {
		expect(RP_ID).toBe('example.com');
		expect(ORIGIN).toBe('https://app.example.com');
	});
});
