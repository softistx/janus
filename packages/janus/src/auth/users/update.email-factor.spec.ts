import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { ada, hasher, password, signUpProved } from '../../../test/auth';
import {
	answer,
	signedInWithTotp,
	setup as withPasskeys,
} from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { key, setup as withFactor } from '../../../test/second-factor';
import { fixedClock } from '../../time/clock';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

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

describe('update, on a type whose e-mail is optional', () => {
	const optional = () => {
		const store = createMemoryStores();
		const auth = janus({
			user: z.strictObject({
				username: z.string(),
				email: z.email().optional(),
			}),
			password: { login: 'username', normalize: 'none' },
			store,
			hasher,
			clock: fixedClock(Date.UTC(2026, 8, 26)),
			secondFactor: { issuer: 'Clinic', keys: [{ id: 'k1', key: key(1) }] },
		});
		return { auth, store };
	};
	/** A user with a waiting factor; their e-mail, when given, is written by the store. */
	const holder = async (email?: string) => {
		const context = optional();
		const { user } = await context.auth.signUp({ username: 'ada', password });
		await context.auth.secondFactor.enroll(user);
		if (email !== undefined) {
			const record = await context.store.users.findUser(user.id);
			if (record === null) throw new Error('expected the user');
			await context.store.users.updateUser(
				record.id,
				{ fields: { ...record.fields, email }, updatedAt: record.updatedAt },
				record.version,
			);
		}
		return { ...context, user };
	};

	it('lets a factor holder clear the e-mail', async () => {
		const { auth, store, user } = await holder('ada@example.test');

		const cleared = await auth.update(user, { email: undefined });

		expect(cleared.email).toBeUndefined();
		expect((await store.users.findUser(user.id))?.secondFactor).not.toBeNull();
	});

	it('refuses to set one, without pointing to changeEmail, and writes nothing', async () => {
		const { auth, store, user } = await holder();
		const before = await store.users.findUser(user.id);

		const refused = await rejection(
			auth.update(user, { email: 'ada@example.test' }),
		);

		expect(refused).toMatchObject({ code: 'EMAIL_CHANGE_NEEDS_PROOF' });
		expect((refused as Error).message).not.toContain('changeEmail');
		expect(await store.users.findUser(user.id)).toEqual(before);
	});
});
