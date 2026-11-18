import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf } from '../../../test/social';
import { resolved } from '../../../test/social-resolver';

describe('social.complete with a resolved provider', () => {
	it('signs in through the provider the resolver answers, looked up once', async () => {
		const { auth, acme, asked } = resolved();
		const start = await auth.social.start({ provider: 'acme' });
		acme.answer('c1', adaGoogle);

		const done = await auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
		});

		expect(done.status).toBe('signedIn');
		expect(acme.exchanged).toHaveLength(1);
		expect(asked).toEqual(['acme', 'acme']);
	});

	it('refuses the callback of a connection deleted since start, with the flow spent and the returnTo', async () => {
		const { auth, acme, connections } = resolved();
		const start = await auth.social.start({
			provider: 'acme',
			returnTo: '/home',
		});
		acme.answer('c1', adaGoogle);
		connections.delete('acme');

		const error = await rejection(
			auth.social.complete({
				callback: callbackOf(start, 'c1'),
				flow: start.flow,
			}),
		);

		expect(error).toMatchObject({
			code: 'SOCIAL_PROVIDER_UNKNOWN',
			provider: 'acme',
			flowSpent: true,
			returnTo: '/home',
		});
		expect(acme.exchanged).toHaveLength(0);
	});
});
