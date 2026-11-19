import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	ada,
	adaGoogle,
	callbackOf,
	fakeProvider,
	password,
} from '../../../test/social';
import { resolved } from '../../../test/social-resolver';

import { SocialError } from '../../errors/janus-error';
import { packFlow, unpackFlow } from './flow-cookie-value';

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

describe('social.complete with a resolved provider: more flows', () => {
	it('links through a resolved provider, keyed by the connection name', async () => {
		const { auth, acme } = resolved();
		const { user, token } = await auth.signUp({ ...ada, password });
		const current = await auth.authenticate(
			new Headers({ authorization: `Bearer ${token}` }),
		);
		if (current === null) throw new Error('expected a session');
		const start = await auth.social.link(current, { provider: 'acme' });
		acme.answer('c1', {
			accountId: 'sub-1',
			email: null,
			emailVerified: false,
		});

		const done = await auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
			current,
			purpose: 'link',
		});

		expect(done).toMatchObject({
			status: 'linked',
			link: { provider: 'acme', accountId: 'sub-1' },
		});
		expect(await auth.social.list(user)).toHaveLength(1);
	});

	it('refuses a link callback whose connection vanished, flow spent, returnTo kept', async () => {
		const { auth, connections } = resolved();
		const { token } = await auth.signUp({ ...ada, password });
		const current = await auth.authenticate(
			new Headers({ authorization: `Bearer ${token}` }),
		);
		if (current === null) throw new Error('expected a session');
		const start = await auth.social.link(current, {
			provider: 'acme',
			returnTo: '/settings',
		});
		connections.delete('acme');

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
					current,
				}),
			),
		).toMatchObject({
			code: 'SOCIAL_PROVIDER_UNKNOWN',
			flowSpent: true,
			returnTo: '/settings',
		});
	});

	it('refuses a non-provider answered at complete with a TypeError, and the flow is spent', async () => {
		let broken = false;
		const { auth, acme } = resolved({
			lookup: async () => (broken ? ({} as never) : acme.provider),
		});
		const start = await auth.social.start({ provider: 'acme' });
		acme.answer('c1', adaGoogle);
		broken = true;
		const input = { callback: callbackOf(start, 'c1'), flow: start.flow };

		expect(await rejection(auth.social.complete(input))).toBeInstanceOf(
			TypeError,
		);
		expect(await rejection(auth.social.complete(input))).toMatchObject({
			code: 'FLOW_EXPIRED',
		});
		expect(acme.exchanged).toHaveLength(0);
	});

	it('lets a PROVIDER_ERROR of the resolver at complete carry the returnTo, the flow spent', async () => {
		let down = false;
		const { auth, acme } = resolved({
			lookup: async () => {
				if (down) throw providerError();
				return acme.provider;
			},
		});
		const start = await auth.social.start({
			provider: 'acme',
			returnTo: '/home',
		});
		down = true;

		expect(
			await rejection(
				auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		).toMatchObject({
			code: 'PROVIDER_ERROR',
			reason: 'unreachable',
			returnTo: '/home',
			flowSpent: true,
		});
	});

	it('never asks the resolver for a name the cookie was edited to', async () => {
		const { auth, asked } = resolved({
			lookup: async (name) => fakeProvider(name).provider,
		});
		const start = await auth.social.start({ provider: 'a' });
		const parsed = unpackFlow(start.flow);
		if (parsed === null) throw new Error('expected a flow');
		const edited = packFlow(parsed.secret, { ...parsed.meta, provider: 'b' });
		asked.length = 0;

		const error = await rejection(
			auth.social.complete({
				callback: callbackOf(start, 'c1'),
				flow: edited,
			}),
		);

		expect(error).toMatchObject({ code: 'FLOW_MISMATCH' });
		expect(asked).toEqual([]);
	});
});

function providerError() {
	return new SocialError('PROVIDER_ERROR', 'the connection: unreachable', {
		reason: 'unreachable',
	});
}
