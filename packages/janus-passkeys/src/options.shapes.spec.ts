import { describe, expect, test } from 'bun:test';
import { RP_ID } from '../test/authenticator';
import { challenge, rp, verifier } from '../test/fixtures';

describe('options', () => {
	test('registration options carry the core challenge, the user, the exclusions and attestation none', async () => {
		const handle = Buffer.from('user-handle-1').toString('base64url');
		const options = await verifier.registrationOptions({
			rp,
			user: { handle, name: 'ada@example.com', displayName: 'Ada' },
			challenge,
			exclude: [{ credentialId: 'abc', transports: ['usb'] }],
		});
		expect(options).toMatchObject({
			challenge,
			rp: { id: RP_ID, name: 'Example' },
			user: { id: handle, name: 'ada@example.com', displayName: 'Ada' },
			attestation: 'none',
			excludeCredentials: [{ id: 'abc', transports: ['usb'] }],
			authenticatorSelection: { userVerification: 'preferred' },
		});
	});

	test('authentication options carry the core challenge and the allowed credentials', async () => {
		const options = await verifier.authenticationOptions({
			rp: { ...rp, userVerification: 'required' },
			challenge,
			allow: [{ credentialId: 'abc', transports: [] }],
		});
		expect(options).toMatchObject({
			challenge,
			rpId: RP_ID,
			userVerification: 'required',
			allowCredentials: [{ id: 'abc' }],
		});
	});
});
