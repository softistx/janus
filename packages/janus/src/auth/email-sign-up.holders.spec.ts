import { describe, expect, it } from 'bun:test';
import { bearer, password } from '../../test/auth';
import { rejection } from '../../test/rejection';
import {
	ada,
	asked,
	kinds,
	session,
	signUpApp,
} from './email-sign-up.fixtures';
import { codeAt, fromBase32, stepAt } from './totp';

for (const [name, flow] of kinds) {
	describe(`${name} with signUp, the address taken before the confirmation`, () => {
		it('signs the holder in under the first-proof rules', async () => {
			const { auth } = signUpApp();
			const issued = await asked(flow, auth);
			// Somebody signs up with Ada's e-mail and a password of their own.
			const squatter = await auth.member.signUp({ email: ada, password });

			const signedIn = await issued.confirm();
			if (signedIn.status !== 'signedIn') throw new Error('expected a session');

			expect(signedIn.created).toBe(false);
			expect(signedIn.user).toMatchObject({
				id: squatter.user.id,
				emailVerified: true,
				hasPassword: false,
			});
			expect(await auth.authenticate(bearer(squatter.token))).toBeNull();
			expect(
				await rejection(auth.member.signIn({ email: ada, password })),
			).toMatchObject({ code: 'CREDENTIALS_INVALID' });
		});

		it('keeps the password of a holder whose e-mail was proved', async () => {
			const { auth } = signUpApp();
			const issued = await asked(flow, auth);
			const { user } = await auth.member.signUp({ email: ada, password });
			await auth.member.verifyEmail.confirm(
				(await auth.member.verifyEmail.send(user)).token,
			);

			const signedIn = await issued.confirm();

			expect(session(signedIn).user).toMatchObject({
				id: user.id,
				hasPassword: true,
			});
		});

		it("asks for the holder's second factor", async () => {
			const { auth, clock } = signUpApp();
			const issued = await asked(flow, auth);
			const { user } = await auth.member.signUp({ email: ada, password });
			await auth.member.verifyEmail.confirm(
				(await auth.member.verifyEmail.send(user)).token,
			);
			const { secret } = await auth.member.secondFactor.enroll(user);
			await auth.member.secondFactor.activate(
				user,
				codeAt(fromBase32(secret), stepAt(clock.now())),
			);

			const result = await issued.confirm();

			expect(result).toMatchObject({ status: 'secondFactor', created: false });
		});

		it('refuses a holder who is inactive', async () => {
			const { auth } = signUpApp();
			const issued = await asked(flow, auth);
			const member = await auth.member.create({ email: ada });
			await auth.member.setActive(member, false);

			expect(await rejection(issued.confirm())).toMatchObject({
				code: 'USER_INACTIVE',
			});
		});

		it('sends nothing to an inactive holder', async () => {
			const { auth } = signUpApp();
			const member = await auth.member.create({ email: ada });
			await auth.member.setActive(member, false);

			expect(await flow(auth, ada)).toBeNull();
		});

		it('creates nobody from what was sent to a user deleted since', async () => {
			const { auth, store } = signUpApp();
			const member = await auth.member.create({ email: ada });
			const issued = await asked(flow, auth);
			await auth.member.delete(member);

			expect(await rejection(issued.confirm())).toMatchObject({
				code: 'TOKEN_UNKNOWN',
			});
			expect(await store.users.findUserByLogin('member', ada)).toBeNull();
		});
	});
}
