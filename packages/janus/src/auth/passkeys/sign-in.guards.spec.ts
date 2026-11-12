import { describe, expect, it } from 'bun:test';
import { ada, password, signUpProved } from '../../../test/auth';
import {
	answer,
	assertion,
	begin,
	setup,
	signedInWithTotp,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';

describe('passkeys as a first factor: what guards it', () => {
	it('refuses a registration to a user whose e-mail is not verified, so a squatter holds no passkey', async () => {
		const context = setup({ firstFactor: true });
		const { auth } = context;
		const created = await auth.signUp({ ...ada, password });

		const refusal = await rejection(
			auth.passkeys.registrationOptions(created.user),
		);

		expect(refusal).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
	});

	it('refuses an assertion that carries no user handle', async () => {
		const context = setup({ firstFactor: true });
		const base = await signedInWithTotp(context);
		await begin(context, base.user);
		const { challenge } = await context.auth.passkeys.registrationOptions(
			base.user,
		);
		await context.auth.passkeys.register(base.current, {
			challenge,
			response: answer(challenge, 'cred-1'),
			name: 'Laptop',
		});

		const next = await context.auth.passkeys.signInOptions();
		const refusal = await rejection(
			context.auth.passkeys.signIn(
				next.challenge,
				assertion(next.options, 'cred-1'),
			),
		);

		expect(refusal).toMatchObject({
			code: 'CREDENTIALS_INVALID',
			reason: 'passkey',
		});
	});

	it('keeps a first-factor passkey when a TOTP is enrolled and activated after it', async () => {
		const context = setup({ firstFactor: true });
		const { auth, codeOf } = context;
		const created = await signUpProved(auth, { ...ada, password });
		await auth.verifyEmail.confirm(
			(await auth.verifyEmail.send(created.user)).token,
		);
		const signed = await auth.signIn({ email: ada.email, password });
		if (signed.status === 'secondFactor') throw new Error('no TOTP yet');
		const current = await auth.authenticate({
			headers: { authorization: `Bearer ${signed.token}` },
		} as never);
		if (current === null) throw new Error('expected a session');
		const { challenge } = await auth.passkeys.registrationOptions(signed.user);
		await auth.passkeys.register(current, {
			challenge,
			response: answer(challenge, 'cred-1'),
			name: 'Laptop',
		});

		const { secret } = await auth.secondFactor.enroll(signed.user);
		await auth.secondFactor.activate(signed.user, codeOf(secret));

		expect(await auth.passkeys.list(signed.user)).toHaveLength(1);
	});
});
