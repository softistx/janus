import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import {
	ada,
	adaGoogle,
	callbackOf,
	password,
	passwordless,
	signInThrough,
	social,
	verifiedMember,
} from '../../../test/social';

describe('social.unlink', () => {
	it('deletes a link and sends user.socialUnlinked with the provider only', async () => {
		const harness = social();
		const user = await verifiedMember(harness.auth);
		await signInThrough(harness, adaGoogle);
		harness.received.length = 0;

		expect(
			await harness.auth.social.unlink(user, {
				provider: 'google',
				accountId: 'google-ada',
			}),
		).toBe(true);

		expect(await harness.auth.social.list(user)).toEqual([]);
		expect(harness.received.map((e) => [e.type, e.provider])).toEqual([
			['user.socialUnlinked', 'google'],
		]);
		expect(JSON.stringify(harness.received)).not.toContain('google-ada');
	});

	it('answers false, with no event, for a link that is not there or not theirs', async () => {
		const harness = social();
		const user = await verifiedMember(harness.auth);
		const other = await harness.auth.signUp({
			email: 'g@example.test',
			name: 'G',
			password,
		});
		await signInThrough(harness, adaGoogle);
		harness.received.length = 0;
		const link = { provider: 'google', accountId: 'google-ada' } as const;

		expect(await harness.auth.social.unlink(other.user, link)).toBe(false);
		expect(
			await harness.auth.social.unlink(user, { ...link, accountId: 'nobody' }),
		).toBe(false);
		expect(await harness.auth.social.unlink('not-an-id', link)).toBe(false);
		expect(harness.received).toEqual([]);
		expect(await harness.auth.social.list(user)).toHaveLength(1);
	});

	it('keeps a user who has a password', async () => {
		const harness = social();
		const user = await verifiedMember(harness.auth);
		await signInThrough(harness, adaGoogle);

		expect(
			await harness.auth.social.unlink(user, {
				provider: 'google',
				accountId: 'google-ada',
			}),
		).toBe(true);
	});

	it('refuses to leave a password-less user no way to sign in (LAST_SIGN_IN_METHOD)', async () => {
		const harness = social();
		const result = await signInThrough(harness, adaGoogle);
		if (result.status !== 'signedIn') throw new Error('session');

		const error = await rejection(
			harness.auth.social.unlink(result.user, {
				provider: 'google',
				accountId: 'google-ada',
			}),
		);

		expect(error).toMatchObject({
			code: 'LAST_SIGN_IN_METHOD',
			provider: 'google',
		});
		expect(await harness.auth.social.list(result.user)).toHaveLength(1);
	});

	it('counts another link as a way in', async () => {
		const harness = social();
		const created = await signInThrough(harness, adaGoogle);
		if (created.status !== 'signedIn') throw new Error('session');
		const current = await harness.auth.authenticate(
			new Headers({ authorization: `Bearer ${created.token}` }),
		);
		if (current === null) throw new Error('session');
		const start = await harness.auth.social.link(current, {
			provider: 'github',
		});
		harness.github.answer('c1', {
			accountId: 'gh-1',
			email: null,
			emailVerified: false,
		});
		await harness.auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
			current,
		});

		expect(
			await harness.auth.social.unlink(created.user, {
				provider: 'google',
				accountId: 'google-ada',
			}),
		).toBe(true);
		expect(
			await rejection(
				harness.auth.social.unlink(created.user, {
					provider: 'github',
					accountId: 'gh-1',
				}),
			),
		).toMatchObject({ code: 'LAST_SIGN_IN_METHOD' });
	});

	it('counts a verified e-mail as a way in on a type with no password only', async () => {
		const { auth, google } = passwordless();
		const start = await auth.social.start({ provider: 'google' });
		google.answer('c1', adaGoogle);
		const result = await auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
		});
		if (result.status !== 'signedIn') throw new Error('session');

		expect(
			await auth.social.unlink(result.user, {
				provider: 'google',
				accountId: 'google-ada',
			}),
		).toBe(true);
	});
});

describe('social.list', () => {
	it("lists a user's links as the application sees them, oldest first", async () => {
		const harness = social();
		const created = await signInThrough(harness, adaGoogle);
		if (created.status !== 'signedIn') throw new Error('session');
		harness.clock.advance(1000);
		const current = await harness.auth.authenticate(
			new Headers({ authorization: `Bearer ${created.token}` }),
		);
		if (current === null) throw new Error('session');
		const start = await harness.auth.social.link(current, {
			provider: 'github',
		});
		harness.github.answer('c1', {
			accountId: 'gh-1',
			email: 'a@gh.test',
			emailVerified: true,
		});
		await harness.auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
			current,
		});

		const links = await harness.auth.social.list(created.user);

		expect(links.map((l) => [l.provider, l.accountId, l.email])).toEqual([
			['google', 'google-ada', ada.email],
			['github', 'gh-1', 'a@gh.test'],
		]);
		expect(links[0]?.linkedAt).toBeInstanceOf(Date);
		expect(Object.keys(links[0] ?? {}).sort()).toEqual([
			'accountId',
			'email',
			'linkedAt',
			'provider',
		]);
	});

	it('is empty for a user with none, and for nobody', async () => {
		const harness = social();
		const { user } = await harness.auth.signUp({ ...ada, password });

		expect(await harness.auth.social.list(user)).toEqual([]);
		expect(await harness.auth.social.list('nobody')).toEqual([]);
	});

	it('is deleted with the user', async () => {
		const harness = social();
		const created = await signInThrough(harness, adaGoogle);
		if (created.status !== 'signedIn') throw new Error('session');

		await harness.auth.delete(created.user);

		expect(await harness.auth.social.list(created.user)).toEqual([]);
		expect(
			await harness.store.socialLinks?.findSocialLink('google', 'google-ada'),
		).toBeNull();
	});
});
