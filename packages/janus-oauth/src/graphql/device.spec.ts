import { describe, expect, it, spyOn } from 'bun:test';
import { GraphQLError } from 'graphql';
import { deviceGraphql, pendingUserCode } from './device.fixtures';
import { ask, codes, signedIn } from './graphql.fixtures';

const lookup = `query ($userCode: String!) {
	oauthDeviceRequest(userCode: $userCode) {
		client { id name host } resource scopes { name label } expiresAt
	}
}`;
const approve = `mutation ($userCode: String!, $scopes: [String!], $bound: OAuthBoundInput) {
	approveOAuthDeviceRequest(userCode: $userCode, scopes: $scopes, bound: $bound)
}`;
const deny =
	'mutation ($userCode: String!) { denyOAuthDeviceRequest(userCode: $userCode) }';

describe('oauthDeviceRequest', () => {
	it('shows the pending request, for a code typed lower case with a space', async () => {
		const env = await deviceGraphql({ scopeLabels: { read: 'Read it' } });
		const { token } = await signedIn(env);
		const typed = (await pendingUserCode(env)).toLowerCase().replace('-', ' ');

		const { body } = await ask(env.yoga, lookup, token, { userCode: typed });

		expect(body.errors).toBeUndefined();
		const view = body.data?.['oauthDeviceRequest'] as {
			client: { id: string; name: string };
			scopes: { name: string; label: string }[];
			expiresAt: string;
		};
		expect(view.client).toMatchObject({
			id: 'device-1',
			name: 'Device client',
		});
		expect(view.scopes).toEqual([
			{ name: 'read', label: 'Read it' },
			{ name: 'write', label: 'write' },
		]);
		expect(new Date(view.expiresAt).getTime()).toBeGreaterThan(
			env.clock.now().getTime(),
		);
	});

	it('answers NOT_FOUND alike for an unknown, a decided and a lapsed code', async () => {
		const env = await deviceGraphql();
		const { token } = await signedIn(env);
		const decided = await pendingUserCode(env);
		await env.oauth.denyDevice(decided);
		const lapsed = await pendingUserCode(env);
		env.clock.advance(11 * 60_000);

		const answers = [];
		for (const userCode of ['BCDF-GHJK', decided, lapsed]) {
			const { status, body } = await ask(env.yoga, lookup, token, { userCode });
			answers.push([status, codes(body), body.errors?.[0]?.message]);
		}
		expect(answers[0]).toEqual([404, ['NOT_FOUND'], answers[0]?.[2]]);
		expect(answers[1]).toEqual(answers[0] as never);
		expect(answers[2]).toEqual(answers[0] as never);
	});

	it('refuses a signed-out caller with UNAUTHENTICATED and reads nothing', async () => {
		const env = await deviceGraphql();
		const userCode = await pendingUserCode(env);
		const spy = spyOn(env.store, 'findDeviceAuthorization');
		const { status, body } = await ask(env.yoga, lookup, undefined, {
			userCode,
		});
		expect(status).toBe(401);
		expect(codes(body)).toEqual(['UNAUTHENTICATED']);
		expect(spy).not.toHaveBeenCalled();
	});
});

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

describe('beforeUserCodeLookup', () => {
	const tooMany = () =>
		new GraphQLError('slow down', {
			extensions: { code: 'RATE_LIMITED', http: { status: 429 } },
		});

	it('runs before each of the three operations, with the context', async () => {
		const seen: unknown[] = [];
		const env = await deviceGraphql({
			beforeUserCodeLookup(ctx) {
				seen.push(typeof ctx.janus.user);
			},
		});
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		await ask(env.yoga, lookup, token, { userCode });
		await ask(env.yoga, approve, token, { userCode });
		await ask(env.yoga, deny, token, { userCode });
		expect(seen).toEqual(['function', 'function', 'function']);
	});

	it('propagates the error it throws and never reads the store', async () => {
		const env = await deviceGraphql({
			beforeUserCodeLookup() {
				throw tooMany();
			},
		});
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		const spy = spyOn(env.store, 'findDeviceAuthorization');
		const decide = spyOn(env.store, 'decideDeviceAuthorization');
		for (const [document, name] of [
			[lookup, 'oauthDeviceRequest'],
			[approve, 'approveOAuthDeviceRequest'],
			[deny, 'denyOAuthDeviceRequest'],
		] as const) {
			const { status, body } = await ask(env.yoga, document, token, {
				userCode,
			});
			expect(status).toBe(429);
			expect(codes(body)).toEqual(['RATE_LIMITED']);
			expect(body.errors?.[0]?.message).toBe('slow down');
			expect(body.data?.[name] ?? null).toBeNull();
		}
		expect(spy).not.toHaveBeenCalled();
		expect(decide).not.toHaveBeenCalled();
	});

	it('is optional: without it the lookups just run', async () => {
		const env = await deviceGraphql();
		const { token } = await signedIn(env);
		const userCode = await pendingUserCode(env);
		const { body } = await ask(env.yoga, lookup, token, { userCode });
		expect(body.errors).toBeUndefined();
	});
});

describe('without the device option', () => {
	it('answers NOT_FOUND for the three operations', async () => {
		const env = await deviceGraphql({}, false);
		const { token } = await signedIn(env);
		for (const document of [lookup, approve, deny]) {
			const { status, body } = await ask(env.yoga, document, token, {
				userCode: 'BCDF-GHJK',
			});
			expect(status).toBe(404);
			expect(codes(body)).toEqual(['NOT_FOUND']);
		}
	});
});
