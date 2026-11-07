import { describe, expect, it } from 'bun:test';
import {
	assertion,
	secondFactorChallenge,
	setup,
	withPasskey,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { key } from '../../../test/second-factor';

describe('what verifies must be what was asked', () => {
	it('refuses a verifier that accepts another credential than the stored one', async () => {
		const context = setup();
		const { auth, store, verifier } = context;
		const { credentialId } = await withPasskey(context);
		const original = verifier.verifyAuthentication;
		verifier.verifyAuthentication = async (input) => {
			const result = await original(input);
			return result.ok ? { ...result, credentialId: 'another' } : result;
		};
		const issued = await secondFactorChallenge(auth);

		const error = await rejection(
			auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, credentialId),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		expect((await store.passkeys?.findPasskey(credentialId))?.lastUsedAt).toBe(
			null,
		);
	});

	it('refuses an assertion once the sealing keys rotated since the options (the trade-off of the first-key HMAC)', async () => {
		const context = setup();
		const { credentialId } = await withPasskey(context);
		const issued = await secondFactorChallenge(context.auth);
		const rotated = setup({
			like: context,
			keys: [
				{ id: 'k2', key: key(2) },
				{ id: 'k1', key: key(1) },
			],
		});

		const error = await rejection(
			rotated.auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, credentialId),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		// The user signs in again, and the new options match the new key.
		const again = await secondFactorChallenge(rotated.auth);
		const signedIn = await rotated.auth.secondFactor.confirmPasskey(
			again.challenge,
			assertion(again.passkeyOptions, credentialId),
		);
		expect(signedIn.status).toBe('signedIn');
	});
});
