import { describe, expect, it } from 'bun:test';
import { ada, bearer, password, setup } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import type { JanusError } from '../../errors/janus-error';
import {
	ADMIN,
	HOUR,
	OLD,
	threeTypes,
} from './reset-password.any-type.fixtures';

const NEW_PASSWORD = 'brand new password';

describe('resetPassword.inspect', () => {
	it('emits no event and ends nothing', async () => {
		const { auth, received } = threeTypes();
		const { token: bearerToken } = await auth.admin.signUp({
			...ADMIN,
			password: OLD,
		});
		const requested = await auth.admin.resetPassword.request(ADMIN.email);
		received.length = 0;

		await auth.admin.resetPassword.inspect(requested?.token ?? '');

		expect(received).toEqual([]);
		expect(await auth.authenticate(bearer(bearerToken))).not.toBeNull();
	});

	it('answers the user a token was issued to, and leaves the token valid', async () => {
		const { auth } = setup();
		const { user } = await auth.signUp({ ...ada, password });
		const requested = await auth.resetPassword.request(ada.email);
		const token = requested?.token ?? '';

		expect(await auth.resetPassword.inspect(token)).toBe(user.id);
		// Asked twice, still the same answer: nothing was spent.
		expect(await auth.resetPassword.inspect(token)).toBe(user.id);
		const reset = await auth.resetPassword.confirm(token, NEW_PASSWORD);

		expect(reset.id).toBe(user.id);
		await auth.signIn({ email: ada.email, password: NEW_PASSWORD });
	});

	it('writes nothing: no session ended, no password changed, e-mail not proved', async () => {
		const { auth } = setup();
		const { user, token: bearerToken } = await auth.signUp({
			...ada,
			password,
		});
		const requested = await auth.resetPassword.request(ada.email);

		await auth.resetPassword.inspect(requested?.token ?? '');

		expect(await auth.authenticate(bearer(bearerToken))).not.toBeNull();
		await auth.signIn({ email: ada.email, password });
		expect((await auth.get(user.id)).emailVerified).toBe(false);
	});

	it('answers null alike for an unknown, a spent, a lapsed and a stale token', async () => {
		const { auth, clock } = setup();
		await auth.signUp({ ...ada, password });
		const spent = (await auth.resetPassword.request(ada.email))?.token ?? '';
		await auth.resetPassword.confirm(spent, NEW_PASSWORD);
		const lapsed = (await auth.resetPassword.request(ada.email))?.token ?? '';
		clock.advance(48 * HOUR);

		const answers = await Promise.all([
			auth.resetPassword.inspect('not-a-token-at-all'),
			auth.resetPassword.inspect(''),
			auth.resetPassword.inspect(spent),
			auth.resetPassword.inspect(lapsed),
		]);

		expect(answers).toEqual([null, null, null, null]);
	});

	it('answers null for a token sent to an e-mail the user no longer has', async () => {
		const { auth, store, clock } = setup();
		const { user } = await auth.signUp({ ...ada, password });
		const requested = await auth.resetPassword.request(ada.email);
		// The e-mail moved without spending the link (a write by another service).
		const stored = await store.users.findUser(user.id);
		await store.users.updateUser(
			user.id,
			{
				updatedAt: clock.now(),
				fields: { ...stored?.fields, email: 'other@example.test' },
			},
			stored?.version ?? 0,
		);

		expect(await auth.resetPassword.inspect(requested?.token ?? '')).toBeNull();
	});

	it('does not answer for a token of another kind', async () => {
		const { auth } = setup();
		const { user } = await auth.signUp({ ...ada, password });
		const verification = await auth.verifyEmail.send(user);

		expect(await auth.resetPassword.inspect(verification.token)).toBeNull();
	});

	it('is UNSUPPORTED on a store without findToken', async () => {
		const base = setup();
		const { findToken: _, ...tokens } = base.store.tokens;
		const { auth } = setup({ store: { ...base.store, tokens } });
		await auth.signUp({ ...ada, password });
		const requested = await auth.resetPassword.request(ada.email);

		const refused = (await rejection(
			auth.resetPassword.inspect(requested?.token ?? ''),
		)) as JanusError;

		expect(refused.code).toBe('UNSUPPORTED');
	});
});
