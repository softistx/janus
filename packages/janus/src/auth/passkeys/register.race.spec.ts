import { describe, expect, it } from 'bun:test';
import { begin, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';

describe('passkeys.register racing a TOTP disable', () => {
	it('deletes the passkey it just inserted, refuses, and emits nothing', async () => {
		const received: UserEvent[] = [];
		const context = setup({ events: (event) => void received.push(event) });
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		const verify = context.verifier.verifyRegistration;
		context.verifier.verifyRegistration = async (input) => {
			const verified = await verify(input);
			await context.auth.secondFactor.disable(user);
			return verified;
		};
		const before = received.length;

		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refusal).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
		expect(await context.store.passkeys?.listUserPasskeys(user.id)).toEqual([]);
		expect(received.slice(before).map((event) => event.type)).toEqual([
			'user.secondFactorDisabled',
		]);
	});
});
