import { describe, expect, it } from 'bun:test';
import {
	ada,
	bearer,
	clientId,
	codeOf,
	query,
	refreshOf,
	refused,
	setup,
	tokenRequest,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';

const authTime = new Date(Date.UTC(2026, 10, 3, 11));

describe('nonce, authTime, amr and acr', () => {
	it('carries the nonce and the decision from the request to the code and both tokens', async () => {
		const { oauth, store, auth, clock, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(query({ nonce: 'n-0S6' }));
		expect(await store.findAuthorizationRequest(requestId)).toMatchObject({
			nonce: 'n-0S6',
		});
		const { redirectTo } = await oauth.approve(user, requestId, {
			authTime,
			amr: ['pwd', 'otp'],
			acr: 'mfa',
		});
		const code = codeOf(redirectTo);
		const carried = {
			nonce: 'n-0S6',
			authTime,
			amr: ['pwd', 'otp'],
			acr: 'mfa',
		};
		const tokens = await oauth.exchange(tokenRequest(code));
		expect(
			await store.findAccessToken(hashOAuthSecret(tokens.access_token)),
		).toMatchObject(carried);
		expect(
			await store.findRefreshToken(hashOAuthSecret(refreshOf(tokens))),
		).toMatchObject(carried);
		// the spent code is answered with what it carried
		expect(
			await store.consumeOAuthCode(hashOAuthSecret(code), clock.now()),
		).toMatchObject({ status: 'replayed', code: carried });
		const next = await oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
		});
		expect(
			await store.findAccessToken(hashOAuthSecret(next.access_token)),
		).toMatchObject(carried);
	});

	it('writes none of the keys when nothing was given', async () => {
		const { oauth, store, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(query());
		const { redirectTo } = await oauth.approve(user, requestId);
		const tokens = await oauth.exchange(tokenRequest(codeOf(redirectTo)));
		const record = await store.findAccessToken(
			hashOAuthSecret(tokens.access_token),
		);
		for (const key of ['nonce', 'authTime', 'amr', 'acr', 'sid']) {
			expect(record).not.toHaveProperty(key);
		}
	});

	it('defaults authTime to when the session proved who the user is', async () => {
		const { oauth, store, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { token } = await auth.signInProven(user.id);
		const current = await auth.authenticate(bearer(token));
		if (current === null) throw new Error('no session');
		const { requestId } = await oauth.authorize(query());
		const { redirectTo } = await oauth.approve(current, requestId);
		const tokens = await oauth.exchange(tokenRequest(codeOf(redirectTo)));
		expect(
			await store.findAccessToken(hashOAuthSecret(tokens.access_token)),
		).toMatchObject({
			authTime: current.session.authenticatedAt,
		});
	});

	it('carries the amr and the time of a proof made elsewhere from signInProven to the tokens', async () => {
		const { oauth, store, auth, clock, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const provedAt = new Date(clock.now().getTime() - 120_000);
		const { token } = await auth.signInProven(user.id, {
			amr: ['pwd', 'otp', 'mfa'],
			authenticatedAt: provedAt,
		});
		const current = await auth.authenticate(bearer(token));
		if (current === null) throw new Error('no session');
		const { requestId } = await oauth.authorize(query());
		const { redirectTo } = await oauth.approve(current, requestId, {
			amr: current.session.amr,
		});
		const tokens = await oauth.exchange(tokenRequest(codeOf(redirectTo)));
		expect(
			await store.findAccessToken(hashOAuthSecret(tokens.access_token)),
		).toMatchObject({ authTime: provedAt, amr: ['pwd', 'otp', 'mfa'] });
	});

	it('defaults sid to the janus session id, an explicit sid wins, and the grants carry it', async () => {
		const { oauth, store, auth, clock, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { token } = await auth.signInProven(user.id);
		const current = await auth.authenticate(bearer(token));
		if (current === null) throw new Error('no session');
		const { requestId } = await oauth.authorize(query());
		const { redirectTo } = await oauth.approve(current, requestId);
		const code = codeOf(redirectTo);
		const tokens = await oauth.exchange(tokenRequest(code));
		const carried = { sid: current.session.id };
		expect(
			await store.findAccessToken(hashOAuthSecret(tokens.access_token)),
		).toMatchObject(carried);
		expect(
			await store.findRefreshToken(hashOAuthSecret(refreshOf(tokens))),
		).toMatchObject(carried);
		expect(
			await store.consumeOAuthCode(hashOAuthSecret(code), clock.now()),
		).toMatchObject({ status: 'replayed', code: carried });
		const next = await oauth.exchange({
			grant_type: 'refresh_token',
			refresh_token: tokens.refresh_token,
			client_id: clientId,
		});
		expect(
			await store.findAccessToken(hashOAuthSecret(next.access_token)),
		).toMatchObject(carried);

		const second = await oauth.authorize(query());
		const given = await oauth.approve(current, second.requestId, {
			sid: 'ses_given',
		});
		const other = await oauth.exchange(tokenRequest(codeOf(given.redirectTo)));
		expect(
			await store.findAccessToken(hashOAuthSecret(other.access_token)),
		).toMatchObject({ sid: 'ses_given' });
	});

	it('refuses a nonce that is repeated or longer than 1 KiB, redirecting the error', async () => {
		const { oauth, ready } = setup();
		await ready;
		const long = await refused(
			oauth.authorize(query({ nonce: 'n'.repeat(1025) })),
		);
		expect(long).toMatchObject({ code: 'invalid_request' });
		expect((long as { redirectTo?: string }).redirectTo).toContain(
			'error=invalid_request',
		);
		const repeated = new URLSearchParams(query() as Record<string, string>);
		repeated.append('nonce', 'a');
		repeated.append('nonce', 'b');
		expect(await refused(oauth.authorize(repeated))).toMatchObject({
			code: 'invalid_request',
		});
	});

	it('refuses an amr that is not an array of strings, before the request is consumed', async () => {
		const { oauth, store, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(query());
		for (const amr of ['pwd', [1], { 0: 'pwd' }]) {
			const error = await refused(
				oauth.approve(user, requestId, { amr: amr as never }),
			);
			expect(error).toBeInstanceOf(TypeError);
		}
		expect(await store.findAuthorizationRequest(requestId)).not.toBeNull();
	});

	it('refuses an empty or non-string sid, before the request is consumed', async () => {
		const { oauth, store, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(query());
		for (const sid of ['', 7, ['ses_1']]) {
			const error = await refused(
				oauth.approve(user, requestId, { sid: sid as never }),
			);
			expect(error).toBeInstanceOf(TypeError);
			expect((error as Error).message).toBe(
				'approve: sid must be a non-empty string',
			);
		}
		expect(await store.findAuthorizationRequest(requestId)).not.toBeNull();
	});

	it('treats an empty session id as no sid, never a sid of an empty string', async () => {
		const { oauth, store, auth, ready } = setup();
		await ready;
		const user = await auth.create(ada);
		const who = {
			via: 'session' as const,
			user,
			session: { id: '', authenticatedAt: authTime, userId: user.id },
		};
		const { requestId } = await oauth.authorize(query());
		const { redirectTo } = await oauth.approve(who, requestId);
		const tokens = await oauth.exchange(tokenRequest(codeOf(redirectTo)));
		const record = await store.findAccessToken(
			hashOAuthSecret(tokens.access_token),
		);
		expect(record).toMatchObject({ authTime });
		expect(record).not.toHaveProperty('sid');
	});
});
