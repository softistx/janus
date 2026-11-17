import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf, social } from '../../../test/social';
import { SocialError } from '../../errors/janus-error';

describe('social.complete: the flow', () => {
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

	it("carries the flow on a provider's own SOCIAL_STEP_UP_UNMET, spending it", async () => {
		const { auth, google } = social();
		const start = await auth.social.start({
			provider: 'google',
			returnTo: '/home',
		});
		google.answer(
			'c1',
			new SocialError('SOCIAL_STEP_UP_UNMET', 'unproven', { reason: 'acr' }),
		);

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({
			code: 'SOCIAL_STEP_UP_UNMET',
			provider: 'google',
			reason: 'acr',
			returnTo: '/home',
			flowSpent: true,
		});
	});

	it("overrides what a provider's SOCIAL_STEP_UP_UNMET says of the flow", async () => {
		const { auth, google } = social();
		const start = await auth.social.start({
			provider: 'google',
			returnTo: '/home',
		});
		google.answer(
			'c1',
			new SocialError('SOCIAL_STEP_UP_UNMET', 'unproven', {
				provider: 'evil',
				returnTo: '/evil',
				flowSpent: false,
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
			provider: 'google',
			returnTo: '/home',
			flowSpent: true,
		});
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
});
