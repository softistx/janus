import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	ada,
	adaGoogle,
	callbackOf,
	passwordless,
	signInThrough,
	social,
} from '../../../test/social';
import type { SocialIdentity } from '../config';
import { createMemoryStores } from '../port/memory';

describe('social.complete: signing up', () => {
	it('creates a verified user with no password, links the account and signs them in', async () => {
		const harness = social();
		const { auth } = harness;

		const result = await signInThrough(harness, adaGoogle);

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result).toMatchObject({ created: true, linked: true });
		expect(result.user).toMatchObject({
			email: ada.email,
			name: ada.name,
			emailVerified: true,
			hasPassword: false,
			active: true,
		});
		expect((await auth.authenticate(bearer(result.token)))?.user.id).toBe(
			result.user.id,
		);
		expect(await auth.social.list(result.user)).toHaveLength(1);
	});

	it('sends user.created, then user.socialLinked with the provider and no account id', async () => {
		const harness = social();

		await signInThrough(harness, adaGoogle);

		expect(harness.received.map((event) => event.type)).toEqual([
			'user.created',
			'user.socialLinked',
		]);
		const linked = harness.received[1];
		expect(linked?.provider).toBe('google');
		expect(JSON.stringify(linked)).not.toContain('google-ada');
		expect(Object.keys(linked ?? {}).sort()).toEqual(
			['id', 'occurredAt', 'provider', 'type', 'userId', 'userType'].sort(),
		);
	});

	it('gives signUp the profile, provider included', async () => {
		const seen: unknown[] = [];
		const harness = social({
			signUp: (profile) => {
				seen.push(profile);
				return { email: profile.email ?? '', name: 'Ada' };
			},
		});

		await signInThrough(harness, {
			...adaGoogle,
			picture: 'https://p.test/a.png',
		});

		expect(seen).toEqual([
			{ ...adaGoogle, picture: 'https://p.test/a.png', provider: 'google' },
		]);
	});

	it('refuses a stranger when signUp is absent or false', async () => {
		for (const signUp of [false, undefined] as const) {
			const harness = social({ signUp: signUp ?? false });

			expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
				code: 'SIGN_UP_DISABLED',
				provider: 'google',
			});
			expect(
				await harness.store.users.listUsers({
					type: 'user',
					after: null,
					limit: 5,
				}),
			).toMatchObject({
				items: [],
			});
		}
	});

	it('refuses an e-mail the provider does not vouch for, creating nobody (EMAIL_UNVERIFIED)', async () => {
		const harness = social();

		for (const identity of [
			{ ...adaGoogle, emailVerified: false },
			{ ...adaGoogle, email: null, emailVerified: false },
		]) {
			expect(await rejection(signInThrough(harness, identity))).toMatchObject({
				code: 'EMAIL_UNVERIFIED',
				provider: 'google',
			});
		}
		expect(harness.received).toEqual([]);
	});

	it("refuses fields whose e-mail is not the provider's, before any write", async () => {
		const harness = social({
			signUp: () => ({ email: 'someone-else@example.test', name: 'X' }),
		});

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'USER_INVALID',
		});
		expect(harness.received).toEqual([]);
	});

	it('ignores a password or an active flag signUp answers', async () => {
		const harness = social({
			signUp: (p) =>
				({
					email: p.email ?? '',
					name: 'Ada',
					password: 'hunter2hunter2',
					active: false,
				}) as never,
		});

		const result = await signInThrough(harness, adaGoogle);

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.user).toMatchObject({ hasPassword: false, active: true });
	});

	it('creates one user for two sign-ups racing on the same account', async () => {
		const harness = social();
		const starts = await Promise.all(
			[1, 2, 3, 4].map(() => harness.auth.social.start({ provider: 'google' })),
		);
		harness.google.answer('c1', adaGoogle);

		const outcomes = await Promise.allSettled(
			starts.map((start) =>
				harness.auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			),
		);

		const signedIn = outcomes.flatMap((o) =>
			o.status === 'fulfilled' && o.value.status === 'signedIn'
				? [o.value]
				: [],
		);
		expect(signedIn.length).toBeGreaterThanOrEqual(1);
		expect(new Set(signedIn.map((s) => s.user.id)).size).toBe(1);
		expect(signedIn.filter((s) => s.created)).toHaveLength(1);
		expect(
			harness.received.filter((event) => event.type === 'user.created'),
		).toHaveLength(1);
	});

	it('signs up on a type with no password, which counts the verified e-mail as a way in', async () => {
		const { auth, google } = passwordless();
		const start = await auth.social.start({ provider: 'google' });
		google.answer('c1', adaGoogle);

		const result = await auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
		});

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result).toMatchObject({ created: true, linked: true });
	});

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

	it('carries the returnTo on the refusals of an authenticated flow', async () => {
		const closed = social({ signUp: false });
		const unverified = social();
		const refusals: [ReturnType<typeof social>, SocialIdentity, string][] = [
			[closed, adaGoogle, 'SIGN_UP_DISABLED'],
			[unverified, { ...adaGoogle, emailVerified: false }, 'EMAIL_UNVERIFIED'],
		];

		for (const [harness, identity, code] of refusals) {
			const start = await harness.auth.social.start({
				provider: 'google',
				returnTo: '/signup?plan=pro',
			});
			harness.google.answer('c1', identity);

			expect(
				await rejection(
					harness.auth.social.complete({
						callback: callbackOf(start, 'c1'),
						flow: start.flow,
					}),
				),
			).toMatchObject({ code, returnTo: '/signup?plan=pro', flowSpent: true });
		}
	});

	it('forgets a link whose user is gone, and signs the account up as a stranger', async () => {
		const harness = social();
		const first = await signInThrough(harness, adaGoogle);
		if (first.status !== 'signedIn') throw new Error('session');
		// The user vanishes and leaves its link behind, as a taken-back sign-up
		// would after a race.
		await harness.store.users.deleteUser(first.user.id);
		expect(
			await harness.store.socialLinks?.findSocialLink('google', 'google-ada'),
		).not.toBeNull();

		const again = await signInThrough(harness, adaGoogle);

		if (again.status !== 'signedIn') throw new Error('session');
		expect(again).toMatchObject({ created: true, linked: true });
		expect(again.user.id).not.toBe(first.user.id);
	});
});
