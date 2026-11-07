import { describe, expect, it } from 'bun:test';
import {
	assertion,
	secondFactorChallenge,
	setup,
	withPasskey,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';

describe('confirmPasskey and userVerification', () => {
	it('refuses an assertion the authenticator did not verify when "required", like a bad one', async () => {
		const context = setup({ userVerification: 'required' });
		const { credentialId } = await withPasskey(context);
		const issued = await secondFactorChallenge(context.auth);

		const error = await rejection(
			context.auth.secondFactor.confirmPasskey(
				issued.challenge,
				assertion(issued.passkeyOptions, credentialId, {
					userVerified: false,
				}),
			),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
		expect(
			(await context.store.passkeys?.findPasskey(credentialId))?.lastUsedAt,
		).toBe(null);
	});

	it('accepts a verified assertion when "required"', async () => {
		const context = setup({ userVerification: 'required' });
		const { credentialId } = await withPasskey(context);
		const issued = await secondFactorChallenge(context.auth);

		const signedIn = await context.auth.secondFactor.confirmPasskey(
			issued.challenge,
			assertion(issued.passkeyOptions, credentialId),
		);

		expect(signedIn.status).toBe('signedIn');
	});

	it('accepts an unverified assertion when "preferred"', async () => {
		const context = setup({ userVerification: 'preferred' });
		const { credentialId } = await withPasskey(context);
		const issued = await secondFactorChallenge(context.auth);

		const signedIn = await context.auth.secondFactor.confirmPasskey(
			issued.challenge,
			assertion(issued.passkeyOptions, credentialId, { userVerified: false }),
		);

		expect(signedIn.status).toBe('signedIn');
	});
});
