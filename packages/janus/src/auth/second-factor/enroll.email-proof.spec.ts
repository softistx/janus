import { describe, expect, it } from 'bun:test';
import { ada, password, signUpProved, unprove } from '../../../test/auth';
import {
	signedInWithTotp,
	setup as withPasskeys,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { setup } from '../../../test/second-factor';

/**
 * The first proof of an e-mail drops the second factor and every passkey, so
 * none is accepted before it: a factor a real member set up must never vanish
 * when they later sign in by link.
 */
describe('a second factor and a passkey need a proved e-mail', () => {
	it('refuses enroll while the e-mail is unproved, and writes nothing', async () => {
		const { auth, store } = setup();
		const { user } = await auth.signUp({ ...ada, password });

		const refused = await rejection(auth.secondFactor.enroll(user));

		expect(refused).toMatchObject({
			code: 'EMAIL_UNVERIFIED',
			userId: user.id,
		});
		expect((await store.users.findUser(user.id))?.secondFactor).toBeNull();
	});

	it('enrolls and activates once the e-mail is proved', async () => {
		const { auth, codeOf } = setup();
		const { user } = await signUpProved(auth, { ...ada, password });

		const { secret } = await auth.secondFactor.enroll(user);
		const active = await auth.secondFactor.activate(user, codeOf(secret));

		expect(active.user.hasSecondFactor).toBe(true);
	});

	it('refuses activate on a factor stored before the proof was required', async () => {
		const { auth, store, codeOf } = setup();
		const { user } = await signUpProved(auth, { ...ada, password });
		const { secret } = await auth.secondFactor.enroll(user);
		await unprove(store, user.id);

		const refused = await rejection(
			auth.secondFactor.activate(user, codeOf(secret)),
		);

		expect(refused).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
		expect((await auth.get(user.id)).hasSecondFactor).toBe(false);
	});

	it('refuses a passkey registration while the e-mail is unproved, beside a TOTP too', async () => {
		const context = withPasskeys();
		const { user } = await signedInWithTotp(context);
		await unprove(context.store, user.id);

		const refused = await rejection(
			context.auth.passkeys.registrationOptions(user),
		);

		expect(refused).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
	});

	it('still wipes a factor left on an unproved account by the first proof', async () => {
		const { auth, store, codeOf } = setup();
		const { user } = await signUpProved(auth, { ...ada, password });
		const { secret } = await auth.secondFactor.enroll(user);
		await auth.secondFactor.activate(user, codeOf(secret));
		await unprove(store, user.id);

		await auth.verifyEmail.proveFirst(user);

		expect((await auth.get(user.id)).hasSecondFactor).toBe(false);
	});
});
