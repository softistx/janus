import { describe, expect, it } from 'bun:test';
import { createMemoryStores } from '../port/memory';
import { rejection } from '../../../test/rejection';
import {
	adaGoogle,
	signInThrough,
	social,
	verifiedMember,
} from '../../../test/social';

describe('social.countLinks', () => {
	it('counts the accounts linked through one provider, and 0 for none', async () => {
		const harness = social();
		expect(await harness.auth.social.countLinks({ provider: 'google' })).toBe(
			0,
		);

		await verifiedMember(harness.auth);
		await signInThrough(harness, adaGoogle);

		expect(await harness.auth.social.countLinks({ provider: 'google' })).toBe(
			1,
		);
		expect(await harness.auth.social.countLinks({ provider: 'github' })).toBe(
			0,
		);
	});

	it('falls to 0 once the link is unlinked', async () => {
		const harness = social();
		const user = await verifiedMember(harness.auth);
		await signInThrough(harness, adaGoogle);
		await harness.auth.social.unlink(user, {
			provider: 'google',
			accountId: 'google-ada',
		});

		expect(await harness.auth.social.countLinks({ provider: 'google' })).toBe(
			0,
		);
	});

	it('refuses a store that cannot count, naming the method', async () => {
		const stores = createMemoryStores();
		const { countSocialLinks: _omitted, ...links } = stores.socialLinks as never as Record<
			string,
			unknown
		>;
		const harness = social({
			store: { ...stores, socialLinks: links as never },
		});

		const error = await rejection(
			harness.auth.social.countLinks({ provider: 'google' }),
		);
		expect(String(error)).toContain('countSocialLinks');
	});
});
