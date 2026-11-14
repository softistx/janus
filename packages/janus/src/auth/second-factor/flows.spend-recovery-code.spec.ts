import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { enrolled, setup } from '../../../test/second-factor';
import type { UserEvent } from '../events';
import { APP_CODE_WINDOW_MS } from './app-code-attempts';

describe('secondFactor.spendRecoveryCode', () => {
	it('spends one code outside a sign-in: opens no session, sends no event, says how many are left', async () => {
		const events: UserEvent[] = [];
		const context = setup({ events: (event) => void events.push(event) });
		const { auth, store } = context;
		const { recoveryCodes, user } = await enrolled(context);
		const [code = ''] = recoveryCodes;
		events.length = 0;

		const spent = await auth.secondFactor.spendRecoveryCode(user, code);

		expect(spent).toMatchObject({
			user: { id: user.id },
			recoveryCodesLeft: 9,
		});
		expect(spent).not.toHaveProperty('token');
		expect(
			(await store.users.findUser(user.id))?.secondFactor?.recoveryCodes,
		).toHaveLength(9);
		expect(events).toEqual([]);
		expect(await auth.secondFactor.recoveryCodesLeft(user)).toBe(9);
	});

	it('refuses the same code twice', async () => {
		const context = setup();
		const { auth } = context;
		const { recoveryCodes, user } = await enrolled(context);
		const [code = ''] = recoveryCodes;
		await auth.secondFactor.spendRecoveryCode(user, code);

		expect(
			await rejection(auth.secondFactor.spendRecoveryCode(user, code)),
		).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 3 });
	});

	it('throttles per user after five wrong codes, the right one included', async () => {
		const context = setup();
		const { auth, store } = context;
		const { recoveryCodes, user } = await enrolled(context);
		const left: unknown[] = [];
		for (let at = 0; at < 5; at += 1) {
			const error = await rejection(
				auth.secondFactor.spendRecoveryCode(user, `wrong-${at}`),
			);
			expect(error).toMatchObject({ code: 'CODE_INVALID' });
			left.push((error as { attemptsLeft?: number }).attemptsLeft);
		}
		expect(left).toEqual([4, 3, 2, 1, 0]);

		const refused = await rejection(
			auth.secondFactor.spendRecoveryCode(user, recoveryCodes[0] ?? ''),
		);

		expect(refused).toMatchObject({
			code: 'CODE_INVALID',
			attemptsLeft: 0,
			reason: 'throttled',
			userId: user.id,
		});
		expect((refused as { retryAfter?: number }).retryAfter).toBeGreaterThan(0);
		expect(
			(await store.users.findUser(user.id))?.secondFactor?.recoveryCodes,
		).toHaveLength(10);
	});

	it('shares its count with regenerateRecoveryCodes, and counts again once the window ends', async () => {
		const context = setup();
		const { auth, clock, wrongCodeOf } = context;
		const { recoveryCodes, secret, user } = await enrolled(context);
		for (let at = 0; at < 5; at += 1) {
			await rejection(
				auth.secondFactor.regenerateRecoveryCodes(user, wrongCodeOf(secret)),
			);
		}
		expect(
			await rejection(
				auth.secondFactor.spendRecoveryCode(user, recoveryCodes[0] ?? ''),
			),
		).toMatchObject({ reason: 'throttled' });

		clock.advance(APP_CODE_WINDOW_MS);

		expect(
			await auth.secondFactor.spendRecoveryCode(user, recoveryCodes[0] ?? ''),
		).toMatchObject({ recoveryCodesLeft: 9 });
	});

	it('is SECOND_FACTOR_NOT_ENROLLED without an active factor, and NOT_FOUND for an unknown user', async () => {
		const context = setup();
		const { auth } = context;
		const { user } = await enrolled(context);
		await auth.secondFactor.disable(user);

		expect(
			await rejection(auth.secondFactor.spendRecoveryCode(user, 'aaaaa-bbbbb')),
		).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
		expect(
			await rejection(
				auth.secondFactor.spendRecoveryCode({ id: 'nobody' }, 'aaaaa-bbbbb'),
			),
		).toMatchObject({ code: 'NOT_FOUND' });
	});
});
