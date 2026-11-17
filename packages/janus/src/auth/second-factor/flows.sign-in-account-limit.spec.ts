import { describe, expect, it } from 'bun:test';
import { ada, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { challenged, enrolled, setup } from '../../../test/second-factor';
import { APP_CODE_WINDOW_MS } from './app-code-attempts';

const TOO_MANY = (flow: string) =>
	`secondFactor.${flow}: too many codes tried — wait for the next 15-minute window`;

/** Tries `count` wrong codes at `challenge` with `confirm`, ignoring each refusal. */
async function wrongConfirms(
	context: ReturnType<typeof setup>,
	challenge: string,
	secret: string,
	count: number,
): Promise<void> {
	for (let at = 0; at < count; at += 1) {
		await rejection(
			context.auth.secondFactor.confirm(challenge, context.wrongCodeOf(secret)),
		);
	}
}

describe('secondFactor.confirm and recover, per account', () => {
	it('refuses every challenge of the account after ten wrong codes across challenges, the right code included', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { secret } = await enrolled(context);

		// Three challenges, four wrong codes each: no challenge reaches its own five.
		for (let round = 0; round < 3; round += 1) {
			const challenge = await challenged(auth);
			await wrongConfirms(context, challenge, secret, round === 2 ? 2 : 4);
		}
		const fresh = await challenged(auth);
		const refused = await rejection(
			auth.secondFactor.confirm(fresh, codeOf(secret)),
		);

		expect(refused).toMatchObject({
			code: 'CODE_INVALID',
			reason: 'throttled',
			attemptsLeft: 0,
			message: TOO_MANY('confirm'),
		});
		expect((refused as { retryAfter: number }).retryAfter).toBeGreaterThan(0);
	});

	it('counts recovery codes in the same account window', async () => {
		const context = setup();
		const { auth } = context;
		const { secret, recoveryCodes } = await enrolled(context);

		for (let round = 0; round < 2; round += 1) {
			await wrongConfirms(context, await challenged(auth), secret, 4);
		}
		const last = await challenged(auth);
		for (let at = 0; at < 2; at += 1) {
			await rejection(auth.secondFactor.recover(last, '0000000000'));
		}
		const refused = await rejection(
			auth.secondFactor.recover(
				await challenged(auth),
				recoveryCodes[0] as string,
			),
		);

		expect(refused).toMatchObject({
			code: 'CODE_INVALID',
			reason: 'throttled',
			message: TOO_MANY('recover'),
		});
	});

	it('leaves the refused challenge unspent, and counts again once the window ends', async () => {
		const context = setup({ secondFactor: { challenge: '30m' } });
		const { auth, clock, codeOf } = context;
		const { secret } = await enrolled(context);
		for (let round = 0; round < 3; round += 1) {
			await wrongConfirms(context, await challenged(auth), secret, 4);
		}
		const waiting = await challenged(auth);
		expect(
			await rejection(auth.secondFactor.confirm(waiting, codeOf(secret))),
		).toMatchObject({ reason: 'throttled' });

		clock.advance(APP_CODE_WINDOW_MS);
		const signedIn = await auth.secondFactor.confirm(waiting, codeOf(secret));

		expect(signedIn.user.email).toBe(ada.email);
	});

	it('does not count another account', async () => {
		const context = setup();
		const { auth } = context;
		const { secret } = await enrolled(context);
		for (let round = 0; round < 3; round += 1) {
			await wrongConfirms(context, await challenged(auth), secret, 4);
		}

		const other = await rejection(
			auth.signIn({ email: 'nobody@example.test', password }),
		);

		expect(other).not.toMatchObject({ reason: 'throttled', attemptsLeft: 0 });
	});

	it('takes the limit from secondFactor.throttle', async () => {
		const context = setup({
			secondFactor: { throttle: { attempts: 6, window: '15m' } },
		});
		const { auth, codeOf } = context;
		const { secret } = await enrolled(context);
		await wrongConfirms(context, await challenged(auth), secret, 4);
		await wrongConfirms(context, await challenged(auth), secret, 2);

		const refused = await rejection(
			auth.secondFactor.confirm(await challenged(auth), codeOf(secret)),
		);

		expect(refused).toMatchObject({ reason: 'throttled' });
	});

	it('counts nothing at the account with throttle: false', async () => {
		const context = setup({ secondFactor: { throttle: false } });
		const { auth, codeOf } = context;
		const { secret } = await enrolled(context);
		for (let round = 0; round < 3; round += 1) {
			await wrongConfirms(context, await challenged(auth), secret, 4);
		}

		const signedIn = await auth.secondFactor.confirm(
			await challenged(auth),
			codeOf(secret),
		);

		expect(signedIn.user.email).toBe(ada.email);
	});

	it('starts the count again once a code is accepted', async () => {
		const context = setup();
		const { auth, clock, codeOf } = context;
		const { secret } = await enrolled(context);
		await wrongConfirms(context, await challenged(auth), secret, 4);
		await wrongConfirms(context, await challenged(auth), secret, 4);
		await auth.secondFactor.confirm(await challenged(auth), codeOf(secret));
		clock.advance(30_000);

		for (let round = 0; round < 2; round += 1) {
			await wrongConfirms(context, await challenged(auth), secret, 4);
		}
		const next = await rejection(
			auth.secondFactor.confirm(
				await challenged(auth),
				context.wrongCodeOf(secret),
			),
		);

		expect(next).toMatchObject({ code: 'CODE_INVALID', attemptsLeft: 4 });
	});
});
