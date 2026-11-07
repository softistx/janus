import { describe, expect, it } from 'bun:test';
import { begin, setup, signedInWithTotp } from '../../../test/passkeys';
import { rejection } from '../../../test/rejection';
import { PasskeyLimitError } from '../../errors/janus-error';
import type { UserEvent } from '../events';

describe('passkeys.maxPerUser', () => {
	it('refuses at the cap with PASSKEY_LIMIT, before the challenge is spent', async () => {
		const context = setup({ maxPerUser: 2 });
		const { user, current } = await signedInWithTotp(context);
		for (const id of ['c1', 'c2']) {
			context.clock.advance(1_000);
			await context.auth.passkeys.register(current, {
				...(await begin(context, user, id)),
				name: id,
			});
		}
		const next = await begin(context, user, 'c3');

		const refusal = await rejection(
			context.auth.passkeys.register(current, { ...next, name: 'three' }),
		);

		expect(refusal).toBeInstanceOf(PasskeyLimitError);
		expect(refusal).toMatchObject({
			code: 'PASSKEY_LIMIT',
			maxActive: 2,
			userId: user.id,
		});
		expect(context.calls.verified).toHaveLength(2);
		// The challenge is still good once a passkey is removed.
		await context.auth.passkeys.remove(current, 'c1');
		const passkey = await context.auth.passkeys.register(current, {
			...next,
			name: 'three',
		});
		expect(passkey.credentialId).toBe('c3');
	});

	it('holds the cap against two registrations at 9: one challenge is live per user, so the second is spent, and at most 10 stay', async () => {
		const received: UserEvent[] = [];
		const context = setup({ events: (event) => void received.push(event) });
		const { user, current } = await signedInWithTotp(context);
		for (let i = 0; i < 9; i += 1) {
			context.clock.advance(1_000);
			await context.auth.passkeys.register(current, {
				...(await begin(context, user, `c${i}`)),
				name: `n${i}`,
			});
		}
		const left = await begin(context, user, 'left');
		const right = await begin(context, user, 'right');
		const before = received.length;

		const outcomes = await Promise.allSettled([
			context.auth.passkeys.register(current, { ...left, name: 'left' }),
			context.auth.passkeys.register(current, { ...right, name: 'right' }),
		]);

		const kept = await context.auth.passkeys.list(user);
		expect(kept.length).toBeLessThanOrEqual(10);
		const refused = outcomes.filter((outcome) => outcome.status === 'rejected');
		expect(refused).toHaveLength(1);
		expect(refused[0]?.reason).toMatchObject({ code: 'TOKEN_SPENT' });
		expect(
			received
				.slice(before)
				.filter((event) => event.type === 'user.passkeyAdded'),
		).toHaveLength(1);
		expect(kept).toHaveLength(10);
	});

	it('is 10 by default', async () => {
		const context = setup();
		const { user, current } = await signedInWithTotp(context);
		for (let i = 0; i < 10; i += 1) {
			context.clock.advance(1_000);
			await context.auth.passkeys.register(current, {
				...(await begin(context, user, `c${i}`)),
				name: `n${i}`,
			});
		}

		const refusal = await rejection(
			context.auth.passkeys.register(current, {
				...(await begin(context, user, 'c10')),
				name: 'eleven',
			}),
		);

		expect(refusal).toMatchObject({ code: 'PASSKEY_LIMIT', maxActive: 10 });
	});
});
