import { describe, expect, test } from 'bun:test';
import type { PasskeyAssertion } from '@softistx/janus';
import { challenge, credentialOf, rp, verifier } from '../test/fixtures';

describe('verifyAuthentication', () => {
	test('an assertion round-trips: the new counter, the backup flag, user verification', async () => {
		const { authenticator, credential } = await credentialOf(4);
		const response = await authenticator.assert({
			challenge,
			counter: 5,
			backedUp: true,
			backupEligible: true,
		});
		expect(
			await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential,
			}),
		).toEqual({
			ok: true,
			credentialId: authenticator.credentialId,
			counter: 5,
			backedUp: true,
			userVerified: true,
		} satisfies PasskeyAssertion);
	});

	test('an unverified user passes under a preferred policy and says so', async () => {
		const { authenticator, credential } = await credentialOf(0);
		const response = await authenticator.assert({
			challenge,
			userVerified: false,
		});
		expect(
			await verifier.verifyAuthentication({
				rp,
				response,
				expectedChallenge: challenge,
				credential,
			}),
		).toMatchObject({ ok: true, userVerified: false });
	});
});
