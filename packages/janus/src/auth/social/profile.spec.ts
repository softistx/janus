import { describe, expect, it } from 'bun:test';
import { bearer, password } from '../../../test/auth';
import {
	ada,
	adaGoogle,
	callbackOf,
	signInThrough,
	social,
} from '../../../test/social';
import { PICTURE_URL_MAX, profileOf } from './profile';

const picture = 'https://tenant.clavixid.com/media/avatar/abc123';
const base = { accountId: 'x', email: null, emailVerified: false };

describe('profileOf', () => {
	it('keeps an https picture and a name', () => {
		expect(profileOf({ ...base, name: 'Ada', picture })).toEqual({
			name: 'Ada',
			picture,
		});
	});

	it('leaves an absent claim absent', () => {
		const profile = profileOf(base);
		expect(profile).toEqual({});
		expect('picture' in profile).toBe(false);
		expect('name' in profile).toBe(false);
	});

	it.each([
		['http', 'http://example.test/a.png'],
		['javascript', 'javascript:alert(1)'],
		['data', 'data:image/png;base64,AAAA'],
		['relative', '/media/avatar/abc'],
		['protocol-relative', '//example.test/a.png'],
		['not a URL', 'not a url'],
		['empty', ''],
		['credentialed', 'https://user:pw@example.test/a.png'],
		['NUL', 'https://example.test/a\u0000.png'],
		['oversized', `https://example.test/${'a'.repeat(PICTURE_URL_MAX)}`],
	])('drops a %s picture', (_label, value) => {
		expect(profileOf({ ...base, picture: value })).toEqual({});
	});

	it('drops a blank, oversized or non-string name', () => {
		expect(profileOf({ ...base, name: '   ' })).toEqual({});
		expect(profileOf({ ...base, name: 'a'.repeat(257) })).toEqual({});
		expect(profileOf({ ...base, name: 42 as unknown as string })).toEqual({});
	});
});

describe('social.complete: the provider profile', () => {
	it('exposes the picture on a sign-up, and on the link event', async () => {
		const harness = social();
		const result = await signInThrough(harness, {
			...adaGoogle,
			picture,
		});
		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.created).toBe(true);
		expect(result.profile).toEqual({ name: ada.name, picture });
		const linked = harness.received.find((e) => e.type === 'user.socialLinked');
		expect(linked?.profile).toEqual({ name: ada.name, picture });
	});

	it('exposes the picture on a sign-in through an existing link', async () => {
		const harness = social();
		await signInThrough(harness, adaGoogle);
		harness.received.length = 0;
		const result = await signInThrough(harness, { ...adaGoogle, picture });
		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.created).toBe(false);
		expect(result.profile.picture).toBe(picture);
	});

	it('exposes the picture on a link flow and its event', async () => {
		const harness = social();
		const { user, token } = await harness.auth.signUp({ ...ada, password });
		const current = await harness.auth.authenticate(bearer(token));
		if (current === null) throw new Error('expected a session');
		const start = await harness.auth.social.link(current, {
			provider: 'github',
		});
		harness.github.answer('c1', {
			accountId: 'gh-1',
			email: null,
			emailVerified: false,
			picture,
		});
		harness.received.length = 0;
		const result = await harness.auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
			current,
		});
		if (result.status !== 'linked') throw new Error('expected a link');
		expect(result.user.id).toBe(user.id);
		expect(result.profile).toEqual({ picture });
		expect(harness.received.map((e) => e.profile)).toEqual([{ picture }]);
	});

	it('exposes the picture on an e-mail match of a verified user, and its event', async () => {
		const harness = social();
		const { user } = await harness.auth.signUp({ ...ada, password });
		await harness.auth.verifyEmail.proveFirst(user);
		harness.received.length = 0;
		const result = await signInThrough(harness, { ...adaGoogle, picture });
		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.linked).toBe(true);
		expect(result.profile.picture).toBe(picture);
		expect(
			harness.received.find((e) => e.type === 'user.socialLinked')?.profile,
		).toEqual({ name: ada.name, picture });
	});

	it.each([
		'http://example.test/a.png',
		'javascript:alert(1)',
		`https://example.test/${'a'.repeat(PICTURE_URL_MAX)}`,
	])('drops an unusable picture from the result and the event', async (bad) => {
		const harness = social();
		const result = await signInThrough(harness, { ...adaGoogle, picture: bad });
		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.profile).toEqual({ name: ada.name });
		expect(
			harness.received.find((e) => e.type === 'user.socialLinked')?.profile,
		).toEqual({ name: ada.name });
	});

	it('leaves an absent picture absent', async () => {
		const harness = social();
		const result = await signInThrough(harness, adaGoogle);
		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect('picture' in result.profile).toBe(false);
	});
});
