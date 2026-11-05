import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf, social } from '../../../test/social';
import { SocialError } from '../../errors/janus-error';

describe('social.complete: the flow', () => {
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
