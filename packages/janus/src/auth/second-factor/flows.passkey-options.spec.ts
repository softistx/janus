import { describe, expect, it } from 'bun:test';
import {
	assertion,
	secondFactorChallenge,
	setup,
	withPasskey,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';

describe('secondFactor.passkeyOptions', () => {
	it('answers the options signIn issued, and the assertion built on them confirms', async () => {
		const context = setup();
		const { auth } = context;
		const { credentialId, user } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);

		const options = await auth.secondFactor.passkeyOptions(issued.challenge);

		expect(options).toEqual(issued.passkeyOptions as Record<string, unknown>);
		const signedIn = await auth.secondFactor.confirmPasskey(
			issued.challenge,
			assertion(options, credentialId),
		);
		expect(signedIn.user.id).toBe(user.id);
	});

	it('counts no attempt and spends nothing, however often it is read', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { credentialId, secret } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);
		for (let call = 0; call < 8; call += 1) {
			await auth.secondFactor.passkeyOptions(issued.challenge);
		}
		const wrong = String(
			(Number(codeOf(secret)) + 500_000) % 1_000_000,
		).padStart(6, '0');
		// Four wrong codes leave the last attempt: eight reads cost none.
		for (let at = 0; at < 4; at += 1) {
			expect(
				await rejection(auth.secondFactor.confirm(issued.challenge, wrong)),
			).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 - at });
		}

		const signedIn = await auth.secondFactor.confirmPasskey(
			issued.challenge,
			assertion(issued.passkeyOptions, credentialId),
		);

		expect(signedIn.status).toBe('signedIn');
	});

	it('refuses an unknown challenge', async () => {
		const context = setup();
		await withPasskey(context);

		expect(
			await rejection(context.auth.secondFactor.passkeyOptions('nope')),
		).toMatchObject({ code: 'TOKEN_UNKNOWN' });
	});

	it('refuses a spent challenge', async () => {
		const context = setup();
		const { auth } = context;
		const { credentialId } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);
		await auth.secondFactor.confirmPasskey(
			issued.challenge,
			assertion(issued.passkeyOptions, credentialId),
		);

		expect(
			await rejection(auth.secondFactor.passkeyOptions(issued.challenge)),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('refuses a lapsed challenge', async () => {
		const context = setup();
		const { auth, clock } = context;
		await withPasskey(context);
		const issued = await secondFactorChallenge(auth);
		clock.advance(issued.expiresAt.getTime() - clock.now().getTime());

		expect(
			await rejection(auth.secondFactor.passkeyOptions(issued.challenge)),
		).toMatchObject({ code: 'TOKEN_EXPIRED' });
	});

	it('refuses a challenge of a user who holds no passkey', async () => {
		const context = setup();
		const { auth } = context;
		const { credentialId, current } = await withPasskey(context);
		const issued = await secondFactorChallenge(auth);
		await auth.passkeys.remove(current, credentialId);

		expect(
			await rejection(auth.secondFactor.passkeyOptions(issued.challenge)),
		).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
	});

	it('is UNSUPPORTED on a tokens store without findToken', async () => {
		const base = setup();
		const { findToken: _, ...tokens } = base.store.tokens;
		const context = setup({ store: { ...base.store, tokens } });
		await withPasskey(context);
		const issued = await secondFactorChallenge(context.auth);

		expect(
			await rejection(
				context.auth.secondFactor.passkeyOptions(issued.challenge),
			),
		).toMatchObject({ code: 'UNSUPPORTED' });
	});
});
