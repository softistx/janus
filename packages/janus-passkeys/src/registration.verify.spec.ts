import { describe, expect, test } from 'bun:test';
import type { PasskeyRegistration } from '@softistx/janus';
import { AAGUID } from '../test/authenticator';
import { registered } from '../test/fixtures';

describe('verifyRegistration', () => {
	test('a registration round-trips into the fields of a PasskeyRecord', async () => {
		const { authenticator, result } = await registered({
			backupEligible: true,
			backedUp: true,
		});
		expect(result).toEqual({
			ok: true,
			credentialId: authenticator.credentialId,
			publicKey: authenticator.publicKey,
			counter: 0,
			transports: ['internal', 'hybrid'],
			aaguid: AAGUID,
			backupEligible: true,
			backedUp: true,
		} satisfies PasskeyRegistration);
	});

	test('a single-device credential is not backup eligible', async () => {
		const { result } = await registered();
		expect(result).toMatchObject({
			ok: true,
			backupEligible: false,
			backedUp: false,
		});
	});
});
