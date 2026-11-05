import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { ada, adaGoogle, signInThrough, social } from '../../../test/social';
import { createMemoryStores } from '../port/memory';

describe('social.complete: signing up', () => {
	it('takes the new user back, and rethrows, when the link cannot be written', async () => {
		const stores = createMemoryStores();
		const failing = {
			...stores,
			socialLinks: {
				...stores.socialLinks,
				insertSocialLink: async () => {
					throw new Error('connect ECONNREFUSED');
				},
			},
		} as never;
		const harness = social({ store: failing });

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'STORE_FAILED',
		});
		expect(await harness.auth.findByEmail(ada.email)).toBeNull();
	});

	it('rethrows the link failure, not the rollback own, when taking the user back fails too', async () => {
		const stores = createMemoryStores();
		const failing = {
			...stores,
			users: {
				...stores.users,
				deleteUser: async () => {
					throw new Error('delete ECONNRESET');
				},
			},
			socialLinks: {
				...stores.socialLinks,
				insertSocialLink: async () => {
					throw new Error('connect ECONNREFUSED');
				},
			},
		} as never;
		const harness = social({ store: failing });

		const error = await rejection(signInThrough(harness, adaGoogle));

		expect(error).toMatchObject({ code: 'STORE_FAILED' });
		expect(
			JSON.stringify(error, Object.getOwnPropertyNames(error)),
		).not.toContain('ECONNRESET');
	});
});
