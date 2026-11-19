import { describe, expect, it } from 'bun:test';
import { ada, bearer, password, signUpProved } from '../../../test/auth';
import { answer, assertion, setup } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';

type Context = ReturnType<typeof setup>;

/** Ada with no TOTP and one passkey, signed in: a passkey-only user. */
async function passkeyOnly(context: Context) {
	const { auth } = context;
	await signUpProved(auth, { ...ada, password });
	const signed = await auth.signIn({ email: ada.email, password });
	if (signed.status === 'secondFactor') throw new Error('unexpected challenge');
	const request = bearer(signed.token);
	const current = await auth.authenticate(request);
	if (current === null) throw new Error('expected a session');
	const { challenge } = await auth.passkeys.registrationOptions(signed.user);
	await auth.passkeys.register(current, {
		challenge,
		response: answer(challenge, 'cred-1'),
		name: 'Laptop',
	});
	context.clock.advance(30_000);
	return { user: signed.user, request };
}

describe('stepUp by passkey for a user with no TOTP', () => {
	it('works with passkeys.firstFactor, and stamps the session', async () => {
		const context = setup({ firstFactor: true });
		const { user, request } = await passkeyOnly(context);

		const issued = await context.auth.stepUp.request(user, { via: 'passkey' });
		const confirmed = await context.auth.stepUp.confirmPasskey(
			request,
			issued.challenge,
			assertion(issued.options, 'cred-1', { counter: 2 }),
		);

		expect(confirmed.authenticatedAt).toEqual(context.clock.now());
	});

	it('requires user verification when the passkey is the only factor', async () => {
		const context = setup({
			firstFactor: true,
			userVerification: 'discouraged',
		});
		const { user, request } = await passkeyOnly(context);
		const issued = await context.auth.stepUp.request(user, { via: 'passkey' });

		const refusal = await rejection(
			context.auth.stepUp.confirmPasskey(
				request,
				issued.challenge,
				assertion(issued.options, 'cred-1', {
					counter: 2,
					userVerified: false,
				}),
			),
		);

		expect(refusal).toMatchObject({ code: 'CODE_INVALID' });
		expect(context.calls.assertions.at(-1)?.rp.userVerification).toBe(
			'required',
		);
		expect(context.calls.assertionOptions.at(-1)?.rp.userVerification).toBe(
			'required',
		);
	});

	it('refuses a user who holds no passkey', async () => {
		const context = setup({ firstFactor: true });
		const { auth } = context;
		await signUpProved(auth, { ...ada, password });
		const signed = await auth.signIn({ email: ada.email, password });
		if (signed.status === 'secondFactor') throw new Error('unexpected');

		expect(
			await rejection(auth.stepUp.request(signed.user, { via: 'passkey' })),
		).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
	});

	it('stays SECOND_FACTOR_NOT_ENROLLED without firstFactor', async () => {
		const context = setup();
		const { auth } = context;
		await signUpProved(auth, { ...ada, password });
		const signed = await auth.signIn({ email: ada.email, password });
		if (signed.status === 'secondFactor') throw new Error('unexpected');

		expect(
			await rejection(auth.stepUp.request(signed.user, { via: 'passkey' })),
		).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
	});
});
