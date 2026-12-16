import { describe, expect, it } from 'bun:test';
import { ada, bearer, password, setup } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import type { JanusError } from '../../errors/janus-error';
import { hashSecret } from '../secrets';
import {
	ADMIN,
	FRESH,
	HOUR,
	LONG_OLD,
	MEMBER,
	OLD,
	threeTypes,
} from './reset-password.any-type.fixtures';

const NEW_PASSWORD = 'brand new password';

describe('resetPassword.inspect', () => {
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

	it('looks a token up by its hash only: the secret is never stored', async () => {
		const { auth, store } = setup();
		await auth.signUp({ ...ada, password });
		const requested = await auth.resetPassword.request(ada.email);

		const stored = await store.tokens.findToken?.(
			hashSecret(requested?.token ?? ''),
			'resetPassword',
		);

		expect(stored?.spentAt).toBeNull();
	});
});

describe('resetPassword.confirm beforeConfirm', () => {
	it('aborts with nothing written: password, verified flag, sessions and token unchanged', async () => {
		const { auth } = setup();
		const { user, token: bearerToken } = await auth.signUp({
			...ada,
			password,
		});
		const requested = await auth.resetPassword.request(ada.email);
		const token = requested?.token ?? '';
		const refusal = new Error('delegated elsewhere');

		const refused = await rejection(
			auth.resetPassword.confirm(token, NEW_PASSWORD, {
				beforeConfirm: () => {
					throw refusal;
				},
			}),
		);

		expect(refused).toBe(refusal);
		// The password is the old one, the e-mail still unproved, the session alive.
		await auth.signIn({ email: ada.email, password });
		expect(
			await rejection(
				auth.signIn({ email: ada.email, password: NEW_PASSWORD }),
			),
		).toMatchObject({ code: 'CREDENTIALS_INVALID' });
		expect((await auth.get(user.id)).emailVerified).toBe(false);
		expect(await auth.authenticate(bearer(bearerToken))).not.toBeNull();
		// The token was not spent: the same link still resets.
		expect(await auth.resetPassword.inspect(token)).toBe(user.id);
		await auth.resetPassword.confirm(token, NEW_PASSWORD);
		await auth.signIn({ email: ada.email, password: NEW_PASSWORD });
	});

	it('runs with the user, before the write, and an async hook is awaited', async () => {
		const { auth } = setup();
		const { user } = await auth.signUp({ ...ada, password });
		const requested = await auth.resetPassword.request(ada.email);
		const seen: { id: string; verified: boolean }[] = [];

		await auth.resetPassword.confirm(requested?.token ?? '', NEW_PASSWORD, {
			beforeConfirm: async (who) => {
				await Promise.resolve();
				seen.push({ id: who.id, verified: who.emailVerified });
			},
		});

		expect(seen).toEqual([{ id: user.id, verified: false }]);
	});

	it('does not run for a token that is not usable, which is refused as ever', async () => {
		const { auth } = setup();
		await auth.signUp({ ...ada, password });
		const spent = (await auth.resetPassword.request(ada.email))?.token ?? '';
		await auth.resetPassword.confirm(spent, NEW_PASSWORD);
		let calls = 0;
		const beforeConfirm = () => {
			calls += 1;
		};

		const unknown = (await rejection(
			auth.resetPassword.confirm('nope', NEW_PASSWORD, { beforeConfirm }),
		)) as JanusError;
		const again = (await rejection(
			auth.resetPassword.confirm(spent, NEW_PASSWORD, { beforeConfirm }),
		)) as JanusError;

		expect(unknown.code).toBe('TOKEN_UNKNOWN');
		expect(again.code).toBe('TOKEN_SPENT');
		expect(calls).toBe(0);
	});

	it('refuses an option that is not a function', async () => {
		const { auth } = setup();
		await auth.signUp({ ...ada, password });
		const requested = await auth.resetPassword.request(ada.email);

		const refused = await rejection(
			auth.resetPassword.confirm(requested?.token ?? '', NEW_PASSWORD, {
				// @ts-expect-error a hook is a function
				beforeConfirm: 'nope',
			}),
		);

		expect(refused).toBeInstanceOf(TypeError);
	});
});

describe('resetPassword at the root of several types', () => {
	it('inspects a token whatever its type, and says which', async () => {
		const { auth } = threeTypes();
		const { user: admin } = await auth.admin.signUp({
			...ADMIN,
			password: OLD,
		});
		const { user: member } = await auth.member.signUp({
			...MEMBER,
			password: LONG_OLD,
		});
		const forAdmin =
			(await auth.admin.resetPassword.request(ADMIN.email))?.token ?? '';
		const forMember =
			(await auth.member.resetPassword.request(MEMBER.email))?.token ?? '';

		expect(await auth.resetPassword.inspect(forAdmin)).toEqual({
			id: admin.id,
			type: 'admin',
		});
		expect(await auth.resetPassword.inspect(forMember)).toEqual({
			id: member.id,
			type: 'member',
		});
		// Per type, a token of another type is no token, and is not spent.
		expect(await auth.admin.resetPassword.inspect(forMember)).toBeNull();
		expect(await auth.admin.resetPassword.inspect(forAdmin)).toBe(admin.id);
		const reset = await auth.resetPassword.confirm(forAdmin, FRESH);
		expect(reset.id).toBe(admin.id);
	});

	it('aborts a root confirm with nothing written', async () => {
		const { auth, received } = threeTypes();
		const { user } = await auth.admin.signUp({ ...ADMIN, password: OLD });
		const token =
			(await auth.admin.resetPassword.request(ADMIN.email))?.token ?? '';
		received.length = 0;

		const refused = await rejection(
			auth.resetPassword.confirm(token, FRESH, {
				beforeConfirm: (who) => {
					throw new Error(`refused ${who.type}`);
				},
			}),
		);

		expect((refused as Error).message).toBe('refused admin');
		expect(received).toEqual([]);
		await auth.admin.signIn({ email: ADMIN.email, password: OLD });
		expect(await auth.resetPassword.inspect(token)).toEqual({
			id: user.id,
			type: 'admin',
		});
	});
});
