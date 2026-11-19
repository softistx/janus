import { describe, expect, it } from 'bun:test';
import {
	ada,
	bearer,
	challenge,
	clientId,
	codeOf,
	issuer,
	query,
	redirectUri,
	refused,
	resource,
	setup,
} from '../../test/flow';

describe('consent: request, approve, deny', () => {
	it('approve redirects with code, state and iss, and records the grant', async () => {
		const { oauth, store, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(query());

		const { redirectTo, grantId } = await oauth.approve(user, requestId);

		const to = new URL(redirectTo);
		expect(`${to.origin}${to.pathname}`).toBe(redirectUri);
		expect(to.searchParams.get('state')).toBe('xyz');
		expect(to.searchParams.get('iss')).toBe(issuer);
		expect(to.searchParams.get('code')).toBeString();
		expect(await store.findGrant(grantId)).toMatchObject({
			userId: user.id,
			clientId,
			resource,
			scopes: ['read', 'write'],
			revokedAt: null,
		});
	});

	it('stores the code hashed, never as handed out', async () => {
		const { oauth, store, auth, clock, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(query());
		const code = codeOf((await oauth.approve(user, requestId)).redirectTo);
		const { hashOAuthSecret } = await import('../secrets');
		const record = await store.consumeOAuthCode(
			hashOAuthSecret(code),
			clock.now(),
		);
		expect(record).toMatchObject({
			status: 'consumed',
			code: { codeChallenge: challenge, codeChallengeMethod: 'S256' },
		});
	});

	describe('scopes subset', () => {
		it('allows fewer scopes than asked, and the grant holds those', async () => {
			const { oauth, store, auth, ready } = setup();
			await ready;
			const user = await auth.create(ada);
			const { requestId } = await oauth.authorize(query());
			const { grantId } = await oauth.approve(user, requestId, {
				scopes: ['read'],
			});
			expect((await store.findGrant(grantId))?.scopes).toEqual(['read']);
		});

		it('refuses more than asked, and the request stays pending', async () => {
			const { oauth, auth, ready } = setup();
			await ready;
			const user = await auth.create(ada);
			const { requestId } = await oauth.authorize(query({ scope: 'read' }));
			expect(
				await refused(
					oauth.approve(user, requestId, { scopes: ['read', 'write'] }),
				),
			).toMatchObject({ code: 'invalid_scope', redirectTo: undefined });
			expect(await oauth.request(requestId)).not.toBeNull();
			await expect(
				oauth.approve(user, requestId, { scopes: ['read'] }),
			).resolves.toBeDefined();
		});
	});

	it('decides once: a second approve or deny finds nothing', async () => {
		const { oauth, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(query());
		await oauth.approve(user, requestId);
		expect(await refused(oauth.approve(user, requestId))).toMatchObject({
			code: 'invalid_request',
		});
		expect(await refused(oauth.deny(requestId))).toMatchObject({
			code: 'invalid_request',
		});
		expect(await oauth.request(requestId)).toBeNull();
	});

	it('concurrent approvals produce one code', async () => {
		const { oauth, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(query());
		const results = await Promise.allSettled([
			oauth.approve(user, requestId),
			oauth.approve(user, requestId),
		]);
		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
	});

	it('deny redirects with access_denied, state and iss, and no code', async () => {
		const { oauth, ready } = setup();
		await ready;
		const { requestId } = await oauth.authorize(query());
		const to = new URL((await oauth.deny(requestId)).redirectTo);
		expect(to.searchParams.get('error')).toBe('access_denied');
		expect(to.searchParams.get('state')).toBe('xyz');
		expect(to.searchParams.get('iss')).toBe(issuer);
		expect(to.searchParams.has('code')).toBe(false);
		expect(await oauth.request(requestId)).toBeNull();
	});

	it('deny takes an error: unmet_authentication_requirements with its description, state and iss', async () => {
		const { oauth, ready } = setup();
		await ready;
		const { requestId } = await oauth.authorize(query());
		const to = new URL(
			(
				await oauth.deny(requestId, {
					error: 'unmet_authentication_requirements',
					description: 'a second factor is required',
				})
			).redirectTo,
		);
		expect(to.searchParams.get('error')).toBe(
			'unmet_authentication_requirements',
		);
		expect(to.searchParams.get('error_description')).toBe(
			'a second factor is required',
		);
		expect(to.searchParams.get('state')).toBe('xyz');
		expect(to.searchParams.get('iss')).toBe(issuer);
		expect(to.searchParams.has('code')).toBe(false);
		expect(await oauth.request(requestId)).toBeNull();
	});

	it('deny refuses an error code an authorization response cannot carry', async () => {
		const { oauth, ready } = setup();
		await ready;
		const { requestId } = await oauth.authorize(query());
		await expect(
			// @ts-expect-error not an authorization endpoint error
			oauth.deny(requestId, { error: 'invalid_grant' }),
		).rejects.toBeInstanceOf(TypeError);
		expect(await oauth.request(requestId)).not.toBeNull();
	});

	describe('the request lapses after 10 minutes', () => {
		it('is not shown, approved or denied once lapsed', async () => {
			const { oauth, auth, clock, ready } = setup();
			await ready;
			const user = await auth.create(ada);
			const { requestId } = await oauth.authorize(query());
			clock.advance(10 * 60_000 - 1);
			expect(await oauth.request(requestId)).not.toBeNull();
			clock.advance(1);
			expect(await oauth.request(requestId)).toBeNull();
			expect(await refused(oauth.approve(user, requestId))).toMatchObject({
				code: 'invalid_request',
			});
			expect(await refused(oauth.deny(requestId))).toMatchObject({
				code: 'invalid_request',
			});
		});

		it('follows lifetimes.request', async () => {
			const { oauth, clock, ready } = setup({ lifetimes: { request: '30s' } });
			await ready;
			const { requestId } = await oauth.authorize(query());
			clock.advance(30_000);
			expect(await oauth.request(requestId)).toBeNull();
		});
	});

	it('a new consent re-uses the user x client x resource grant and replaces its scopes', async () => {
		const { oauth, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const first = await oauth.approve(
			user,
			(await oauth.authorize(query())).requestId,
		);
		const second = await oauth.approve(
			user,
			(await oauth.authorize(query({ scope: 'read' }))).requestId,
		);
		expect(second.grantId).toBe(first.grantId);
	});

	describe('with the signed-in session (auth)', () => {
		it('consent() answers the request and who is signed in', async () => {
			const { oauth, auth, ready } = setup();
			await ready;
			const user = await auth.create(ada);
			const { token } = await auth.signInProven(user.id);
			const { requestId } = await oauth.authorize(query());

			const anonymous = await oauth.consent(new Headers(), requestId);
			expect(anonymous).toMatchObject({
				authorization: { requestId },
				signedIn: null,
			});
			const signed = await oauth.consent(bearer(token), requestId);
			expect(signed?.signedIn?.user.id).toBe(user.id);
			expect(await oauth.consent(new Headers(), 'unknown')).toBeNull();
			// The Authenticated goes straight into approve.
			if (signed?.signedIn)
				await expect(
					oauth.approve(signed.signedIn, requestId),
				).resolves.toBeDefined();
		});

		it('freshWithin refuses a session that proved who it is longer ago, with STEP_UP_REQUIRED', async () => {
			const { oauth, auth, clock, ready } = setup({ freshWithin: '10m' });
			await ready;
			const user = await auth.create(ada);
			const { token } = await auth.signInProven(user.id);
			const { requestId } = await oauth.authorize(query());
			clock.advance(11 * 60_000);
			const { requestId: fresh } = await oauth.authorize(query());
			const current = await auth.authenticate(bearer(token));
			expect(current).not.toBeNull();
			if (!current) return;
			expect(await refused(oauth.approve(current, requestId))).toMatchObject({
				code: 'STEP_UP_REQUIRED',
			});
			expect(await oauth.request(fresh)).not.toBeNull(); // nothing consumed
			// a bare user cannot be checked for freshness
			await expect(oauth.approve(user, fresh)).rejects.toThrow(TypeError);
		});

		it('freshWithin lets a fresh session through', async () => {
			const { oauth, auth, ready } = setup({ freshWithin: '10m' });
			await ready;
			const user = await auth.create(ada);
			const { token } = await auth.signInProven(user.id);
			const { requestId } = await oauth.authorize(query());
			const current = await auth.authenticate(bearer(token));
			if (current)
				await expect(oauth.approve(current, requestId)).resolves.toBeDefined();
		});
	});
});
