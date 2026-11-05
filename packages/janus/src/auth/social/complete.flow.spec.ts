import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf, social } from '../../../test/social';
import { SocialError } from '../../errors/janus-error';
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

	it('refuses a cookie whose returnTo was changed, spending the flow', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({
			provider: 'google',
			returnTo: '/home',
		});
		google.answer('c1', adaGoogle);
		const [secret = ''] = start.flow.split('.');
		const body = ['user', 'google', '0', '/admin'].join('\u0000');
		const changed = `${secret}.${Buffer.from(body).toString('base64url')}`;

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: changed,
				}),
			),
		).toMatchObject({ code: 'FLOW_MISMATCH' });
		expect(google.exchanged).toHaveLength(0);
		// Spent: the honest cookie is no good any more.
		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({ code: 'FLOW_EXPIRED' });
	});

	it('refuses a cookie changed to name another provider', async () => {
		const { auth, github } = social();
		const start = await auth.social.start({ provider: 'google' });
		const [secret = ''] = start.flow.split('.');
		const body = ['user', 'github', '0', ''].join('\u0000');
		const changed = `${secret}.${Buffer.from(body).toString('base64url')}`;
		github.answer('c1', adaGoogle);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: changed,
				}),
			),
		).toMatchObject({ code: 'FLOW_MISMATCH' });
		expect(github.exchanged).toHaveLength(0);
	});

	it('answers PROVIDER_ERROR, with the cause, when the exchange fails', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({ provider: 'google' });
		const cause = new Error('invalid_grant');
		google.answer('c1', cause);

		const error = await rejection(
			auth.social.complete({
				callback: callbackOf(start, 'c1'),
				flow: start.flow,
			}),
		);

		expect(error).toMatchObject({ code: 'PROVIDER_ERROR', provider: 'google' });
		expect((error as Error).cause).toBe(cause);
	});

	it('passes a JanusError of the provider through as it is', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({ provider: 'google' });
		google.answer(
			'c1',
			new SocialError('PROVIDER_ERROR', 'denied', {
				provider: 'google',
				reason: 'denied',
			}),
		);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({ code: 'PROVIDER_ERROR', reason: 'denied' });
	});

	it('refuses an identity it cannot keep, as PROVIDER_ERROR', async () => {
		const { auth, google } = social();
		const bad = [
			{ ...adaGoogle, accountId: '' },
			{ ...adaGoogle, accountId: 'a\u0000b' },
			{ ...adaGoogle, email: undefined },
			{ ...adaGoogle, emailVerified: 'yes' },
		];
		for (const identity of bad) {
			const start = await auth.social.start({ provider: 'google' });
			google.answer('c1', identity as never);
			expect(
				await rejection(
					auth.social.complete({
						callback: callbackOf(start, 'c1'),
						flow: start.flow,
					}),
				),
			).toMatchObject({ code: 'PROVIDER_ERROR', reason: 'refused' });
		}
	});

	it('wants the callback as URLSearchParams', async () => {
		const { auth } = social();
		const start = await auth.social.start({ provider: 'google' });

		expect(
			await rejection(
				auth.social.complete({
					callback: 'code=c1' as never,
					flow: start.flow,
				}),
			),
		).toBeInstanceOf(TypeError);
	});

	it('says the flow is unspent on a cookie or state refused before the spend, and spent after', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({
			provider: 'google',
			returnTo: '/home',
		});
		google.answer('c1', adaGoogle);

		const noState = await rejection(
			auth.social.complete({
				callback: new URLSearchParams(),
				flow: start.flow,
			}),
		);
		const noCookie = await rejection(
			auth.social.complete({ callback: callbackOf(start, 'c1'), flow: 'x' }),
		);
		expect(noState).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: false });
		expect(noCookie).toMatchObject({ code: 'FLOW_MISMATCH', flowSpent: false });
		expect((noState as { returnTo?: unknown }).returnTo).toBeUndefined();

		const input = { callback: callbackOf(start, 'c1'), flow: start.flow };
		await auth.social.complete(input);
		const again = await rejection(auth.social.complete(input));
		expect(again).toMatchObject({ code: 'FLOW_EXPIRED', flowSpent: true });
		expect((again as { returnTo?: unknown }).returnTo).toBeUndefined();
	});

	it('carries the returnTo of the authenticated flow on a provider failure, and on nothing before', async () => {
		const { auth, google } = social();
		const start = await auth.social.start({
			provider: 'google',
			returnTo: '/home',
		});
		google.answer('c1', new Error('invalid_grant'));

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({
			code: 'PROVIDER_ERROR',
			returnTo: '/home',
			flowSpent: true,
		});
	});

	it("carries the returnTo through a provider's own PROVIDER_ERROR, keeping its reason", async () => {
		const { auth, google } = social();
		const start = await auth.social.start({
			provider: 'google',
			returnTo: '/home',
		});
		google.answer(
			'c1',
			new SocialError('PROVIDER_ERROR', 'denied', {
				provider: 'google',
				reason: 'denied',
			}),
		);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({
			code: 'PROVIDER_ERROR',
			reason: 'denied',
			returnTo: '/home',
		});
	});
});
