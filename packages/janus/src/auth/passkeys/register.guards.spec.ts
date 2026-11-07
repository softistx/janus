import { describe, expect, it } from 'bun:test';
import { begin, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';

describe('passkeys.register', () => {
	it('is fresh: a session that proved who it is freshWithin ago is STEP_UP_REQUIRED, before anything is spent', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);

		context.clock.advance(10 * 60_000 - 1);
		// Fresh until the last millisecond…
		const stillFresh = await begin(context, user, 'cred-fresh');
		await context.auth.passkeys.register(current, {
			...stillFresh,
			name: 'Fresh',
		});
		context.clock.advance(1);
		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refusal).toMatchObject({
			code: 'STEP_UP_REQUIRED',
			userId: user.id,
		});
		// The refusal came before the challenge was spent or the verifier asked.
		expect(context.calls.verified).toHaveLength(1);
	});

	it('honours passkeys.freshWithin', async () => {
		const context = setup({ freshWithin: '1h' });
		const { user, current } = await signedInWithTotp(context);
		context.clock.advance(30 * 60_000);
		const { challenge, response } = await begin(context, user);

		const passkey = await context.auth.passkeys.register(current, {
			challenge,
			response,
			name: 'Late',
		});

		expect(passkey.credentialId).toBe('cred-1');
	});

	it('refuses when the TOTP went inactive since the options were issued', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		await context.auth.secondFactor.disable(user);

		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(refusal).toMatchObject({ code: 'SECOND_FACTOR_NOT_ENROLLED' });
		expect(context.calls.verified).toEqual([]);
		expect(await context.store.passkeys?.listUserPasskeys(user.id)).toEqual([]);
	});

	it('does not let a verifier outage pass for a refusal: it propagates', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		const { challenge, response } = await begin(context, user);
		context.verifier.verifyRegistration = async () => {
			throw new Error('library blew up');
		};

		const failure = await rejection(
			context.auth.passkeys.register(current, {
				challenge,
				response,
				name: 'Laptop',
			}),
		);

		expect(failure).toEqual(new Error('library blew up'));
	});
});
