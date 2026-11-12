import { describe, expect, it } from 'bun:test';
import { ada, password, signUpProved } from '../../../test/auth';
import {
	answer,
	signedInWithTotp,
	setup as withPasskeys,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { setup as withFactor } from '../../../test/second-factor';

const moved = 'countess@example.test';

/**
 * `update` writes an e-mail it did not prove, and the first proof of the new
 * address drops the factor and the passkeys: so it refuses to move the e-mail
 * of a user who holds one, and `changeEmail` — which proves the new address —
 * is the way.
 */
describe('update, the e-mail of a user who holds a factor or a passkey', () => {
	it('refuses an active second factor, and writes nothing', async () => {
		const context = withFactor();
		const { user } = await signUpProved(context.auth, { ...ada, password });
		const { secret } = await context.auth.secondFactor.enroll(user);
		await context.auth.secondFactor.activate(user, context.codeOf(secret));
		const before = await context.store.users.findUser(user.id);

		const refused = await rejection(
			context.auth.update(user, { email: moved }),
		);

		expect(refused).toMatchObject({
			code: 'EMAIL_CHANGE_NEEDS_PROOF',
			userId: user.id,
		});
		expect(await context.store.users.findUser(user.id)).toEqual(before);
	});

	it('refuses a waiting second factor, and writes nothing', async () => {
		const context = withFactor();
		const { user } = await signUpProved(context.auth, { ...ada, password });
		await context.auth.secondFactor.enroll(user);
		const before = await context.store.users.findUser(user.id);

		const refused = await rejection(
			context.auth.update(user, { email: moved }),
		);

		expect(refused).toMatchObject({ code: 'EMAIL_CHANGE_NEEDS_PROOF' });
		expect(await context.store.users.findUser(user.id)).toEqual(before);
	});

	it('refuses a passkey held without any second factor', async () => {
		const context = withPasskeys({ firstFactor: true, totp: false });
		const { user } = await signUpProved(context.auth, { ...ada, password });
		const signed = await context.auth.signIn({ email: ada.email, password });
		if (signed.status === 'secondFactor') throw new Error('no TOTP');
		const current = await context.auth.authenticate({
			authorization: `Bearer ${signed.token}`,
		});
		if (current === null) throw new Error('expected a session');
		const { challenge } = await context.auth.passkeys.registrationOptions(user);
		await context.auth.passkeys.register(current, {
			challenge,
			response: answer(challenge, 'cred-1'),
			name: 'Laptop',
		});
		const before = await context.store.users.findUser(user.id);

		const refused = await rejection(
			context.auth.update(user, { email: moved }),
		);

		expect(refused).toMatchObject({ code: 'EMAIL_CHANGE_NEEDS_PROOF' });
		expect(await context.store.users.findUser(user.id)).toEqual(before);
		expect(await context.auth.passkeys.list(user)).toHaveLength(1);
	});

	it('lets the factor holder change the e-mail through changeEmail, factor kept', async () => {
		const context = withPasskeys();
		const { user } = await signedInWithTotp(context);

		const { token } = await context.auth.changeEmail.send(user, moved);
		await context.auth.changeEmail.confirm(token);

		const after = await context.store.users.findUser(user.id);
		expect(after?.secondFactor).not.toBeNull();
		expect(after?.emailVerifiedAt).not.toBeNull();
	});

	it('still writes the other fields of a factor holder, and the same e-mail in another case', async () => {
		const context = withFactor();
		const { user } = await signUpProved(context.auth, { ...ada, password });
		const { secret } = await context.auth.secondFactor.enroll(user);
		await context.auth.secondFactor.activate(user, context.codeOf(secret));

		const renamed = await context.auth.update(user, { name: 'Ada King' });
		const recased = await context.auth.update(user, {
			email: ada.email.toUpperCase(),
		});

		expect(renamed.name).toBe('Ada King');
		expect(recased.hasSecondFactor).toBe(true);
	});

	it('still moves the e-mail of a user with no factor, and leaves it unproved', async () => {
		const context = withFactor();
		const { user } = await signUpProved(context.auth, { ...ada, password });

		const updated = await context.auth.update(user, { email: moved });

		expect(updated.email).toBe(moved);
		const stored = await context.store.users.findUser(user.id);
		expect(stored?.emailVerifiedAt).toBeNull();
	});
});
