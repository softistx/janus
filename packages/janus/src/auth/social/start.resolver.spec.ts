import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { fakeProvider } from '../../../test/social';
import { resolved } from '../../../test/social-resolver';

describe('social.start with a resolved provider', () => {
	it('starts a flow with the provider the resolver answers', async () => {
		const { auth, acme, asked } = resolved();

		const start = await auth.social.start({ provider: 'acme' });

		expect(start.url).toStartWith('https://acme.test/authorize?state=');
		expect(acme.asked).toHaveLength(1);
		expect(asked).toEqual(['acme']);
	});

	it('keeps the static provider first, and never asks the resolver for it', async () => {
		const { auth, google, asked } = resolved();

		await auth.social.start({ provider: 'google' });

		expect(google.asked).toHaveLength(1);
		expect(asked).toEqual([]);
	});

	it('refuses a name the resolver does not know with SOCIAL_PROVIDER_UNKNOWN', async () => {
		const { auth } = resolved();

		expect(
			await rejection(auth.social.start({ provider: 'nobody' })),
		).toMatchObject({ code: 'SOCIAL_PROVIDER_UNKNOWN', provider: 'nobody' });
	});

	it('never asks the resolver for a name that is not a provider name', async () => {
		const { auth, asked } = resolved();

		const error = await rejection(
			auth.social.start({ provider: 'Not A Name' }),
		);

		expect(error).toMatchObject({ code: 'SOCIAL_PROVIDER_UNKNOWN' });
		expect(asked).toEqual([]);
	});

	it('refuses an answer that is not a provider with a TypeError, no flow begun', async () => {
		const { auth } = resolved({ lookup: async () => ({}) as never });

		expect(
			await rejection(auth.social.start({ provider: 'acme' })),
		).toBeInstanceOf(TypeError);
	});

	it('takes a per-request step-up from a resolved provider that supports it', async () => {
		const stepUp = fakeProvider('acme', true);
		const { auth } = resolved({ lookup: async () => stepUp.provider });

		await auth.social.start({ provider: 'acme', stepUp: { maxAge: 0 } });

		expect(stepUp.asked[0]?.stepUp).toEqual({ acrValues: null, maxAge: 0 });
	});

	it('refuses a step-up a resolved provider does not support, as a static one', async () => {
		const { auth } = resolved();

		expect(
			await rejection(
				auth.social.start({ provider: 'acme', stepUp: { maxAge: 0 } }),
			),
		).toBeInstanceOf(TypeError);
	});
});
