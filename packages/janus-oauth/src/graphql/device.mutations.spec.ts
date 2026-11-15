import { describe, expect, it } from 'bun:test';
import {
	approve,
	deny,
	deviceGraphql,
	pendingUserCode,
} from './device.fixtures';
import { ask, codes, signedIn } from './graphql.fixtures';

describe('approveOAuthDeviceRequest', () => {
	it('allows all the scopes, and the device then polls an access token', async () => {
		const env = await deviceGraphql();
		const { token, user } = await signedIn(env);
		const userCode = await pendingUserCode(env);

		const { body } = await ask(env.yoga, approve, token, { userCode });

		expect(body.data?.['approveOAuthDeviceRequest']).toBe(true);
		const [grant] = await env.store.listUserGrants(user.id);
		expect(grant?.scopes).toEqual(['read', 'write']);
		expect(await env.oauth.deviceRequest(userCode)).toBeNull();
	});

	it('narrows to a subset of the scopes', async () => {
		const env = await deviceGraphql();
		const { token, user } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		await ask(env.yoga, approve, token, { userCode, scopes: ['read'] });
		const [grant] = await env.store.listUserGrants(user.id);
		expect(grant?.scopes).toEqual(['read']);
	});

	it('answers NOT_FOUND for a scope wider than asked, as a missed code, and keeps the request', async () => {
		const env = await deviceGraphql();
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		const { status, body } = await ask(env.yoga, approve, token, {
			userCode,
			scopes: ['read', 'admin'],
		});
		const missed = await ask(env.yoga, approve, token, {
			userCode: 'BCDF-GHJK',
			scopes: ['read'],
		});
		expect(status).toBe(404);
		expect(codes(body)).toEqual(['NOT_FOUND']);
		expect(body.errors?.[0]?.message).toBe(missed.body.errors?.[0]?.message);
		expect(await env.oauth.deviceRequest(userCode)).not.toBeNull();
	});

	it('refuses an empty scopes list with BAD_USER_INPUT, not NOT_FOUND, and keeps the request', async () => {
		const env = await deviceGraphql();
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		const { status, body } = await ask(env.yoga, approve, token, {
			userCode,
			scopes: [],
		});
		expect(status).toBe(400);
		expect(codes(body)).toEqual(['BAD_USER_INPUT']);
		expect(await env.oauth.deviceRequest(userCode)).not.toBeNull();
	});

	it('asks for a step-up when the session is older than freshWithin', async () => {
		const env = await deviceGraphql({ freshWithin: '5m' });
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		env.clock.advance(6 * 60_000);
		const { status, body } = await ask(env.yoga, approve, token, { userCode });
		expect(status).toBe(403);
		expect(codes(body)).toEqual(['STEP_UP_REQUIRED']);
		expect(await env.oauth.deviceRequest(userCode)).not.toBeNull();
	});

	it('binds the grant to an object the viewer may use, and refuses another', async () => {
		const env = await deviceGraphql({
			bound: { allowed: (_viewer, bound) => bound.id === 'w-1' },
		});
		const { token, user } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		const refused = await ask(env.yoga, approve, token, {
			userCode,
			bound: { type: 'workspace', id: 'w-2' },
		});
		expect(codes(refused.body)).toEqual(['FORBIDDEN']);

		await ask(env.yoga, approve, token, {
			userCode,
			bound: { type: 'workspace', id: 'w-1' },
		});
		const [grant] = await env.store.listUserGrants(user.id);
		expect(grant?.bound).toEqual({ type: 'workspace', id: 'w-1' });
	});

	it('answers NOT_FOUND for a decided code, and for a signed-out caller UNAUTHENTICATED', async () => {
		const env = await deviceGraphql();
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		expect(
			codes((await ask(env.yoga, approve, undefined, { userCode })).body),
		).toEqual(['UNAUTHENTICATED']);
		await ask(env.yoga, approve, token, { userCode });
		expect(
			codes((await ask(env.yoga, approve, token, { userCode })).body),
		).toEqual(['NOT_FOUND']);
	});
});

describe('denyOAuthDeviceRequest', () => {
	it('refuses the request, once', async () => {
		const env = await deviceGraphql();
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		const { body } = await ask(env.yoga, deny, token, { userCode });
		expect(body.data?.['denyOAuthDeviceRequest']).toBe(true);
		expect(await env.oauth.deviceRequest(userCode)).toBeNull();
		const again = await ask(env.yoga, deny, token, { userCode });
		expect(codes(again.body)).toEqual(['NOT_FOUND']);
	});

	it('refuses a signed-out caller and leaves the request pending', async () => {
		const env = await deviceGraphql();
		const userCode = await pendingUserCode(env);
		const { body } = await ask(env.yoga, deny, undefined, { userCode });
		expect(codes(body)).toEqual(['UNAUTHENTICATED']);
		expect(await env.oauth.deviceRequest(userCode)).not.toBeNull();
	});
});
