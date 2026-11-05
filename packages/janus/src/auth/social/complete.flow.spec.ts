import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf, social } from '../../../test/social';
import { deriveFlow } from './flow-secret';

describe('social.complete: the flow', () => {
	it('hands the provider the state, nonce and verifier it was started with', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({ provider: 'google' });
		google.answer('c1', adaGoogle);

		await auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
		});

		expect(google.exchanged).toEqual(google.asked);
	});

	it('refuses a missing or malformed cookie before spending anything', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({ provider: 'google' });
		const callback = callbackOf(start, 'c1');
		google.answer('c1', adaGoogle);

		for (const flow of ['', 'nonsense', `${start.flow}.extra`, undefined]) {
			expect(
				await rejection(
					auth.social.complete({ callback, flow: flow as string }),
				),
			).toMatchObject({ code: 'FLOW_MISMATCH' });
		}
		// The flow is still good.
		expect(
			(await auth.social.complete({ callback, flow: start.flow })).status,
		).toBe('signedIn');
	});

	it("refuses a state that is not the flow's, and leaves the flow unspent", async () => {
		const { auth, google } = social();
		const start = await auth.social.start({ provider: 'google' });
		google.answer('c1', adaGoogle);

		const foreign = new URLSearchParams({ code: 'c1', state: 'x'.repeat(43) });
		expect(
			await rejection(
				auth.social.complete({ callback: foreign, flow: start.flow }),
			),
		).toMatchObject({ code: 'FLOW_MISMATCH' });
		expect(
			await rejection(
				auth.social.complete({
					callback: new URLSearchParams({ code: 'c1' }),
					flow: start.flow,
				}),
			),
		).toMatchObject({ code: 'FLOW_MISMATCH' });
		expect(google.exchanged).toHaveLength(0);

		const real = await auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
		});
		expect(real.status).toBe('signedIn');
	});

	it('spends the flow: a second callback is FLOW_EXPIRED', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({ provider: 'google' });
		google.answer('c1', adaGoogle);
		const input = { callback: callbackOf(start, 'c1'), flow: start.flow };

		await auth.social.complete(input);

		expect(await rejection(auth.social.complete(input))).toMatchObject({
			code: 'FLOW_EXPIRED',
		});
	});

	it('opens one session for a callback replayed at once', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({ provider: 'google' });
		google.answer('c1', adaGoogle);
		const input = { callback: callbackOf(start, 'c1'), flow: start.flow };

		const outcomes = await Promise.allSettled(
			Array.from({ length: 8 }, () => auth.social.complete(input)),
		);

		expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
		expect(google.exchanged).toHaveLength(1);
	});

	it('answers FLOW_EXPIRED for a flow past its lifetime, and spends it', async () => {
		const { auth, google, clock } = social();
		const start = await auth.social.start({ provider: 'google' });
		google.answer('c1', adaGoogle);
		clock.advance(600_001);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({ code: 'FLOW_EXPIRED' });
		expect(google.exchanged).toHaveLength(0);
	});

	it('answers FLOW_EXPIRED for a secret nobody issued', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({ provider: 'google' });
		const secret = 'A'.repeat(43);
		const forged = `${secret}.${start.flow.split('.')[1]}`;
		google.answer('c1', adaGoogle);

		expect(
			await rejection(
				auth.social.complete({
					callback: new URLSearchParams({
						code: 'c1',
						state: deriveFlow(secret).state,
					}),
					flow: forged,
				}),
			),
		).toMatchObject({ code: 'FLOW_EXPIRED' });
	});
});
