import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { adaGoogle, callbackOf } from '../../../test/social';
import { resolved } from '../../../test/social-resolver';
import { StoreFailure } from '../../errors/janus-error';

describe('social flows over a resolver that fails', () => {
	it('lets a StoreFailure from the resolver out of start, identity kept', async () => {
		const failure = new StoreFailure('connections down', { cause: null });
		const { auth } = resolved({
			lookup: async () => {
				throw failure;
			},
		});

		expect(await rejection(auth.social.start({ provider: 'acme' }))).toBe(
			failure,
		);
	});

	it('lets a StoreFailure from the resolver out of complete, identity kept', async () => {
		const failure = new StoreFailure('connections down', { cause: null });
		let down = false;
		const { auth, acme } = resolved({
			lookup: async () => {
				if (down) throw failure;
				return acme.provider;
			},
		});
		const start = await auth.social.start({ provider: 'acme' });
		acme.answer('c1', adaGoogle);
		down = true;

		const input = { callback: callbackOf(start, 'c1'), flow: start.flow };

		expect(await rejection(auth.social.complete(input))).toBe(failure);

		// The flow was spent before the lookup: the user has to start again.
		down = false;
		expect(await rejection(auth.social.complete(input))).toMatchObject({
			code: 'FLOW_EXPIRED',
		});
	});

	it('does not turn any other throw of the resolver into PROVIDER_ERROR', async () => {
		const { auth } = resolved({
			lookup: async () => {
				throw new RangeError('boom');
			},
		});

		expect(
			await rejection(auth.social.start({ provider: 'acme' })),
		).toBeInstanceOf(RangeError);
	});
});
