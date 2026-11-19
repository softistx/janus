import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	ada,
	adaGoogle,
	callbackOf,
	password,
	signInThrough,
	social,
	verifiedMember,
} from '../../../test/social';
import type { SocialProfile } from '../config';
import { squatted } from './complete.unverified-holder.fixtures';

describe('social.complete: an unverified user holds the e-mail', () => {
	it('refuses by default, on every attempt', async () => {
		const harness = await squatted(social());

		for (const _ of [1, 2]) {
			expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
				code: 'EMAIL_NOT_VERIFIED_FOR_LINK',
			});
		}
		expect(
			await harness.auth.authenticate(bearer(harness.token)),
		).not.toBeNull();
	});

	it("with 'replace', proves the e-mail on the provider's word, links and signs the owner in", async () => {
		const harness = await squatted(social({ unverifiedHolder: 'replace' }));

		const result = await signInThrough(harness, adaGoogle);

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result).toMatchObject({
			provider: 'google',
			created: false,
			linked: true,
			replaced: true,
		});
		expect(result.user.id).toBe(harness.user.id);
		expect(result.user.emailVerified).toBe(true);
		expect(await harness.auth.social.list(harness.user)).toMatchObject([
			{ provider: 'google', accountId: 'google-ada' },
		]);
		expect(
			(await harness.auth.authenticate(bearer(result.token)))?.user.id,
		).toBe(harness.user.id);
	});

	it("with 'replace', leaves nothing of whoever held the account: session, password", async () => {
		const harness = await squatted(social({ unverifiedHolder: 'replace' }));

		await signInThrough(harness, adaGoogle);

		expect(await harness.auth.authenticate(bearer(harness.token))).toBeNull();
		expect(
			await rejection(harness.auth.signIn({ email: ada.email, password })),
		).toMatchObject({ code: 'CREDENTIALS_INVALID' });
		expect(harness.received.map((event) => event.type)).toEqual([
			'user.emailVerified',
			'user.passwordChanged',
			'user.socialLinked',
		]);
	});

	it("with 'replace', deletes the social accounts whoever held the account had linked", async () => {
		const harness = await squatted(social({ unverifiedHolder: 'replace' }));
		const theirs = { accountId: 'gh-eve', email: null, emailVerified: false };
		const start = await harness.auth.social.link(harness.current, {
			provider: 'github',
		});
		harness.github.answer('c1', theirs);
		await harness.auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
			current: harness.current,
		});
		harness.received.length = 0;

		await signInThrough(harness, adaGoogle);

		expect(await harness.auth.social.list(harness.user)).toMatchObject([
			{ provider: 'google', accountId: 'google-ada' },
		]);
		expect(
			harness.received
				.filter((event) => event.type === 'user.socialUnlinked')
				.map((event) => event.provider),
		).toEqual(['github']);
		// Their account no longer signs in as the user: it is a stranger's again.
		expect(
			await rejection(signInThrough(harness, theirs, 'github')),
		).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
	});

	it('asks a hook, with the holder and the profile, and follows its answer', async () => {
		const asked: unknown[] = [];
		let answer: 'refuse' | 'replace' = 'refuse';
		const harness = await squatted(
			social({
				unverifiedHolder: async (
					holder: { readonly id: string; readonly type: string },
					profile: SocialProfile,
				) => {
					asked.push([holder, profile.provider, profile.accountId]);
					return answer;
				},
			}),
		);

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'EMAIL_NOT_VERIFIED_FOR_LINK',
		});
		expect(
			await harness.auth.authenticate(bearer(harness.token)),
		).not.toBeNull();
		expect(harness.received).toEqual([]);

		answer = 'replace';
		const result = await signInThrough(harness, adaGoogle);

		expect(result).toMatchObject({ status: 'signedIn', replaced: true });
		expect(asked).toEqual([
			[{ id: harness.user.id, type: 'user' }, 'google', 'google-ada'],
			[{ id: harness.user.id, type: 'user' }, 'google', 'google-ada'],
		]);
	});

	it('refuses whatever a hook answers that is not replace', async () => {
		const harness = await squatted(
			social({ unverifiedHolder: (() => true) as never }),
		);

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'EMAIL_NOT_VERIFIED_FOR_LINK',
		});
		expect(
			await harness.auth.authenticate(bearer(harness.token)),
		).not.toBeNull();
	});

	it('never replaces on an e-mail the provider does not vouch for, and does not ask the hook', async () => {
		let asked = 0;
		const harness = await squatted(
			social({
				unverifiedHolder: () => {
					asked += 1;
					return 'replace';
				},
			}),
		);

		expect(
			await rejection(
				signInThrough(harness, { ...adaGoogle, emailVerified: false }),
			),
		).toMatchObject({ code: 'EMAIL_NOT_VERIFIED_FOR_LINK' });
		expect(asked).toBe(0);
		expect(
			await harness.auth.authenticate(bearer(harness.token)),
		).not.toBeNull();
	});

	it('refuses an inactive holder before anything of theirs is dropped', async () => {
		const harness = await squatted(social({ unverifiedHolder: 'replace' }));
		await harness.auth.setActive(harness.user, false);
		harness.received.length = 0;

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'USER_INACTIVE',
		});
		expect(harness.received).toEqual([]);
		expect(await harness.auth.social.list(harness.user)).toEqual([]);
	});

	it('leaves a verified holder as it is: linked, not replaced, the password kept', async () => {
		const harness = social({ unverifiedHolder: 'replace' });
		const user = await verifiedMember(harness.auth);

		const result = await signInThrough(harness, adaGoogle);

		expect(result).toMatchObject({
			status: 'signedIn',
			linked: true,
			replaced: false,
		});
		expect(
			(await harness.auth.signIn({ email: ada.email, password })).status,
		).toBe('signedIn');
		expect(await harness.auth.social.list(user)).toHaveLength(1);
	});

	it('answers replaced: false for a sign-up and for an account already linked', async () => {
		const harness = social({ unverifiedHolder: 'replace' });

		expect(await signInThrough(harness, adaGoogle)).toMatchObject({
			created: true,
			replaced: false,
		});
		expect(await signInThrough(harness, adaGoogle)).toMatchObject({
			linked: false,
			replaced: false,
		});
	});

	it('refuses, when janus() is called, a policy that is neither a word it knows nor a function', () => {
		expect(() => social({ unverifiedHolder: 'takeover' as never })).toThrow(
			/social\.unverifiedHolder must be 'refuse', 'replace' or a function/,
		);
	});
});
