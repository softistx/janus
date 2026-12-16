import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { challenged, enrolled, setup } from '../../../test/second-factor';

const refusal = new Error('upstream account disabled');

describe('secondFactor.confirm and recover: the guard option', () => {
	it('runs on confirm once the code matched, with the user, and the sign-in opens', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { secret, user } = await enrolled(context);
		const seen: string[] = [];

		const signedIn = await auth.secondFactor.confirm(
			await challenged(auth),
			codeOf(secret),
			{ guard: (who) => void seen.push(who.id) },
		);

		expect(seen).toEqual([user.id]);
		expect(signedIn.user.id).toBe(user.id);
	});

	it('does not run on a wrong code', async () => {
		const context = setup();
		const { auth, wrongCodeOf } = context;
		const { secret } = await enrolled(context);
		let called = false;

		const error = await rejection(
			auth.secondFactor.confirm(await challenged(auth), wrongCodeOf(secret), {
				guard: () => {
					called = true;
				},
			}),
		);

		expect(error).toMatchObject({ code: 'CODE_INVALID' });
		expect(called).toBe(false);
	});

	it('opens no session when confirm is refused, rethrows what the guard threw and leaves the code usable', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { secret, user } = await enrolled(context);
		const challenge = await challenged(auth);
		// The sign-up's own session.
		const before = (await auth.sessions.list(user)).length;

		const error = await rejection(
			auth.secondFactor.confirm(challenge, codeOf(secret), {
				guard: () => {
					throw refusal;
				},
			}),
		);

		expect(error).toBe(refusal);
		expect(await auth.sessions.list(user)).toHaveLength(before);
		// Nothing was spent: the same code and challenge still sign in.
		const signedIn = await auth.secondFactor.confirm(challenge, codeOf(secret));
		expect(signedIn.user.id).toBe(user.id);
	});

	it('runs on recover with the user and opens the session', async () => {
		const context = setup();
		const { auth } = context;
		const { recoveryCodes, user } = await enrolled(context);
		const seen: string[] = [];

		const signedIn = await auth.secondFactor.recover(
			await challenged(auth),
			recoveryCodes[0] ?? '',
			{ guard: (who) => void seen.push(who.id) },
		);

		expect(seen).toEqual([user.id]);
		expect(signedIn.recoveryCodesLeft).toBe(9);
	});

	it('opens no session when recover is refused, and the recovery code is not spent', async () => {
		const context = setup();
		const { auth } = context;
		const { recoveryCodes, user } = await enrolled(context);
		const [code = ''] = recoveryCodes;
		const challenge = await challenged(auth);
		// The sign-up's own session.
		const before = (await auth.sessions.list(user)).length;

		const error = await rejection(
			auth.secondFactor.recover(challenge, code, {
				guard: async () => {
					throw refusal;
				},
			}),
		);

		expect(error).toBe(refusal);
		expect(await auth.sessions.list(user)).toHaveLength(before);
		expect(
			(await context.store.users.findUser(user.id))?.secondFactor
				?.recoveryCodes,
		).toHaveLength(10);
		const signedIn = await auth.secondFactor.recover(challenge, code);
		expect(signedIn.recoveryCodesLeft).toBe(9);
	});

	it('refuses a guard that is not a function', async () => {
		const context = setup();
		const { auth, codeOf } = context;
		const { secret } = await enrolled(context);

		const error = await rejection(
			auth.secondFactor.confirm(await challenged(auth), codeOf(secret), {
				guard: 'no' as never,
			}),
		);

		expect(error).toBeInstanceOf(TypeError);
	});
});
