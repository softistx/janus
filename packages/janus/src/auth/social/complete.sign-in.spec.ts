import { describe, expect, it } from 'bun:test';
import { bearer, hasher, person } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { key } from '../../../test/second-factor';
import {
	ada,
	adaGoogle,
	callbackOf,
	fakeProvider,
	password,
	signInThrough,
	social,
} from '../../../test/social';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import { codeAt, fromBase32, stepAt } from '../totp';

/** A verified `ada` who signed up with a password. */
async function member(harness = social()) {
	const { user } = await harness.auth.signUp({ ...ada, password });
	await harness.auth.verifyEmail.proveFirst(user);
	return { ...harness, user };
}

describe('social.complete: signing in', () => {
	it('signs in the user a linked account belongs to', async () => {
		const harness = await member();
		await signInThrough(harness, adaGoogle);
		harness.received.length = 0;

		const result = await signInThrough(harness, adaGoogle);

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result).toMatchObject({
			provider: 'google',
			created: false,
			linked: false,
			returnTo: null,
		});
		expect(result.user.id).toBe(harness.user.id);
		expect(
			(await harness.auth.authenticate(bearer(result.token)))?.user.id,
		).toBe(harness.user.id);
		expect(harness.received).toEqual([]);
	});

	it('answers the returnTo the flow was started with', async () => {
		const harness = await member();
		const start = await harness.auth.social.start({
			provider: 'google',
			returnTo: '/patients?page=2',
		});
		harness.google.answer('c1', adaGoogle);

		const result = await harness.auth.social.complete({
			callback: callbackOf(start, 'c1'),
			flow: start.flow,
		});

		expect(result.returnTo).toBe('/patients?page=2');
	});

	it('links a user matched by a verified e-mail, both sides vouching, and signs them in', async () => {
		const harness = await member();

		const result = await signInThrough(harness, adaGoogle);

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result).toMatchObject({ created: false, linked: true });
		expect(result.user.id).toBe(harness.user.id);
		expect(await harness.auth.social.list(harness.user)).toMatchObject([
			{ provider: 'google', accountId: 'google-ada', email: ada.email },
		]);
	});

	it('matches the e-mail however it is written', async () => {
		const harness = await member();

		const result = await signInThrough(harness, {
			...adaGoogle,
			email: '  Ada@Example.TEST ',
		});

		expect(result.status).toBe('signedIn');
	});

	it('refuses to link when the provider does not vouch for the e-mail', async () => {
		const harness = await member();

		const error = await rejection(
			signInThrough(harness, { ...adaGoogle, emailVerified: false }),
		);

		expect(error).toMatchObject({
			code: 'EMAIL_NOT_VERIFIED_FOR_LINK',
			provider: 'google',
		});
		expect(await harness.auth.social.list(harness.user)).toEqual([]);
	});

	it('refuses to link when the local account never verified its e-mail', async () => {
		const harness = social();
		await harness.auth.signUp({ ...ada, password });

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'EMAIL_NOT_VERIFIED_FOR_LINK',
		});
	});

	it('does not sign in by e-mail an account that is linked to somebody else', async () => {
		const harness = await member();
		await signInThrough(harness, adaGoogle);
		const other = await harness.auth.signUp({
			email: 'grace@example.test',
			name: 'Grace',
			password,
		});
		await harness.auth.verifyEmail.proveFirst(other.user);

		const result = await signInThrough(harness, {
			...adaGoogle,
			email: 'grace@example.test',
		});

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.user.id).toBe(harness.user.id);
	});

	it('refuses an inactive user, linked or matched', async () => {
		const harness = await member();
		await harness.auth.setActive(harness.user, false);

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'USER_INACTIVE',
		});
	});

	it('links nothing for an inactive user matched by e-mail', async () => {
		const harness = await member();
		await harness.auth.setActive(harness.user, false);
		harness.received.length = 0;

		await rejection(signInThrough(harness, adaGoogle));

		expect(await harness.auth.social.list(harness.user)).toEqual([]);
		expect(harness.received).toEqual([]);
	});

	it('refuses an inactive user whose account is already linked', async () => {
		const harness = await member();
		await signInThrough(harness, adaGoogle);
		await harness.auth.setActive(harness.user, false);

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'USER_INACTIVE',
		});
	});

	it('asks for the second factor of a user who has one', async () => {
		const harness = await member(social({ secondFactor: true }));
		await signInThrough(harness, adaGoogle);
		const enrolment = await harness.auth.secondFactor.enroll(harness.user);
		await harness.auth.secondFactor.activate(
			harness.user,
			codeAt(fromBase32(enrolment.secret), stepAt(harness.clock.now())),
		);

		const result = await signInThrough(harness, adaGoogle);

		expect(result.status).toBe('secondFactor');
		expect(result).toMatchObject({ returnTo: null });
		expect('token' in result).toBe(false);
	});

	it('reports a new device, when the sign-in names one', async () => {
		const google = fakeProvider('google');
		const received: string[] = [];
		const auth = janus({
			user: person,
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher,
			devices: { keys: [{ id: 'd1', key: key(2) }] },
			social: { providers: { google: google.provider } },
			events: (event) => void received.push(event.type),
		});
		const { user } = await auth.signUp({ ...ada, password });
		await auth.verifyEmail.proveFirst(user);
		const start = await auth.social.start({ provider: 'google' });
		google.answer('c1', adaGoogle);

		const result = await auth.social.complete(
			{ callback: callbackOf(start, 'c1'), flow: start.flow },
			{ device: null },
		);

		if (result.status !== 'signedIn') throw new Error('expected a session');
		expect(result.newDevice).toBe(true);
		expect(result.deviceToken).not.toBeNull();
		expect(received).toContain('user.newDeviceSignedIn');
	});

	it('carries the returnTo on the refusals after the flow was authenticated', async () => {
		const harness = await member();
		const attempt = async (identity: typeof adaGoogle) => {
			const start = await harness.auth.social.start({
				provider: 'google',
				returnTo: '/back',
			});
			harness.google.answer('c1', identity);
			return rejection(
				harness.auth.social.complete({
					callback: callbackOf(start, 'c1'),
					flow: start.flow,
				}),
			);
		};

		expect(await attempt({ ...adaGoogle, emailVerified: false })).toMatchObject(
			{
				code: 'EMAIL_NOT_VERIFIED_FOR_LINK',
				returnTo: '/back',
				flowSpent: true,
			},
		);
		await harness.auth.setActive(harness.user, false);
		expect(await attempt(adaGoogle)).toMatchObject({
			code: 'USER_INACTIVE',
			returnTo: '/back',
			flowSpent: true,
		});
		expect(await attempt({ ...adaGoogle, accountId: '' })).toMatchObject({
			code: 'PROVIDER_ERROR',
			returnTo: '/back',
		});
	});
});
