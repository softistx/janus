import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	adaGoogle,
	callbackOf,
	social,
	verifiedMember,
} from '../../../test/social';
import { StoreFailure } from '../../errors/janus-error';
import { createMemoryStores } from '../port/memory';
import type { JanusStores } from '../port/types';

/** The reference stores, with one method replaced by one that fails. */
function failing(
	slot: 'socialLinks' | 'tokens' | 'users',
	method: string,
): JanusStores {
	const stores = createMemoryStores();
	return {
		...stores,
		[slot]: {
			...stores[slot],
			[method]: async () => {
				throw new Error('connect ECONNREFUSED');
			},
		},
	};
}

describe('social flows over a store that fails', () => {
	it.each([
		['socialLinks', 'findSocialLink'],
		['socialLinks', 'insertSocialLink'],
		['tokens', 'consumeToken'],
		['users', 'findUserByLogin'],
	] as const)(
		'answers STORE_FAILED, never an absence, when %s.%s fails',
		async (slot, method) => {
			const harness = social({ store: failing(slot, method) });
			const start = await harness.auth.social.start({ provider: 'google' });
			harness.google.answer('c1', adaGoogle);

			const error = await rejection(
				harness.auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			);

			expect(error).toBeInstanceOf(StoreFailure);
			expect((error as StoreFailure).slot).toBe(slot);
		},
	);

	it('answers STORE_FAILED when listing fails', async () => {
		const harness = social({
			store: failing('socialLinks', 'listUserSocialLinks'),
		});
		const user = await verifiedMember(harness.auth);

		expect(await rejection(harness.auth.social.list(user))).toBeInstanceOf(
			StoreFailure,
		);
	});

	it('answers STORE_FAILED when the delete of an unlink fails, the link kept', async () => {
		const harness = social({
			store: failing('socialLinks', 'deleteSocialLink'),
		});
		const user = await verifiedMember(harness.auth);
		harness.google.answer('c1', adaGoogle);
		const start = await harness.auth.social.start({ provider: 'google' });
		await harness.auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
		});

		const error = await rejection(
			harness.auth.social.unlink(user, {
				provider: 'google',
				accountId: 'google-ada',
			}),
		);

		expect(error).toBeInstanceOf(StoreFailure);
		expect(await harness.auth.social.list(user)).toHaveLength(1);
	});

	it('does not fail the flow when the events listener throws', async () => {
		const harness = social({
			events: () => {
				throw new Error('queue down');
			},
		});
		const start = await harness.auth.social.start({ provider: 'google' });
		harness.google.answer('c1', adaGoogle);

		const result = await harness.auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
		});

		expect(result.status).toBe('signedIn');
	});
});
