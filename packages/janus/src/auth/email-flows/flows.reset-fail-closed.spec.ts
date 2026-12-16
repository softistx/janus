import { describe, expect, it } from 'bun:test';
import { ada, bearer, hasher, password, setup } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import type { JanusError } from '../../errors/janus-error';
import { fixedClock } from '../../time/clock';
import type { UserEvent } from '../events';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { Account, ADMIN, FRESH, OLD } from './reset-password.any-type.fixtures';

const NEW_PASSWORD = 'brand new password';

describe('resetPassword.confirm beforeConfirm, failing closed', () => {
	// A read that disagrees with the spend (a lagging replica): findToken
	// answers nothing, consumeToken still takes the link.
	function laggingRead() {
		const received: UserEvent[] = [];
		const base = createMemoryStores();
		const store = {
			...base,
			tokens: { ...base.tokens, findToken: async () => null },
		};
		const auth = janus({
			users: { admin: { schema: Account, password: { login: 'email' } } },
			store,
			hasher,
			clock: fixedClock(Date.UTC(2026, 8, 26)),
			events: (event) => void received.push(event),
		});
		return { auth, received };
	}

	it('runs the hook after the spend when the read found nothing usable, and writes nothing', async () => {
		const { auth, received } = laggingRead();
		const { user, token: bearerToken } = await auth.admin.signUp({
			...ADMIN,
			password: OLD,
		});
		const token =
			(await auth.admin.resetPassword.request(ADMIN.email))?.token ?? '';
		received.length = 0;
		let calls = 0;

		const refused = await rejection(
			auth.admin.resetPassword.confirm(token, FRESH, {
				beforeConfirm: () => {
					calls += 1;
					throw new Error('delegated elsewhere');
				},
			}),
		);

		expect((refused as Error).message).toBe('delegated elsewhere');
		expect(calls).toBe(1);
		await auth.admin.signIn({ email: ADMIN.email, password: OLD });
		expect((await auth.admin.get(user.id)).emailVerified).toBe(false);
		expect(await auth.authenticate(bearer(bearerToken))).not.toBeNull();
		expect(received).toEqual([]);
		// Only the link was lost.
		expect(
			await rejection(auth.admin.resetPassword.confirm(token, FRESH)),
		).toMatchObject({ code: 'TOKEN_SPENT' });
	});

	it('calls a passing hook exactly once on that path, and resets', async () => {
		const { auth } = laggingRead();
		await auth.admin.signUp({ ...ADMIN, password: OLD });
		const token =
			(await auth.admin.resetPassword.request(ADMIN.email))?.token ?? '';
		let calls = 0;

		await auth.admin.resetPassword.confirm(token, FRESH, {
			beforeConfirm: () => {
				calls += 1;
			},
		});

		expect(calls).toBe(1);
		await auth.admin.signIn({ email: ADMIN.email, password: FRESH });
	});

	it('refuses a token spent by another caller inside the hook, keeping their password', async () => {
		const { auth } = setup();
		await auth.signUp({ ...ada, password });
		const token = (await auth.resetPassword.request(ada.email))?.token ?? '';

		const refused = (await rejection(
			auth.resetPassword.confirm(token, NEW_PASSWORD, {
				beforeConfirm: async () => {
					await auth.resetPassword.confirm(token, 'the other password');
				},
			}),
		)) as JanusError;

		expect(refused.code).toBe('TOKEN_SPENT');
		await auth.signIn({ email: ada.email, password: 'the other password' });
	});

	it('is UNSUPPORTED without findToken, with nothing written and the link valid', async () => {
		const base = setup();
		const { findToken: _, ...tokens } = base.store.tokens;
		const { auth } = setup({ store: { ...base.store, tokens } });
		await auth.signUp({ ...ada, password });
		const token = (await auth.resetPassword.request(ada.email))?.token ?? '';

		const refused = (await rejection(
			auth.resetPassword.confirm(token, NEW_PASSWORD, {
				beforeConfirm: () => undefined,
			}),
		)) as JanusError;

		expect(refused.code).toBe('UNSUPPORTED');
		await auth.signIn({ email: ada.email, password });
		await auth.resetPassword.confirm(token, NEW_PASSWORD);
	});
});
