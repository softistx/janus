import { describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import {
	ada,
	bearer,
	codeOf,
	issuer,
	otherResource,
	query,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import { protectedResource } from '../http/protected-resource';
import { type BearerAccounts, type BearerApiKey, bearerCaller } from './caller';

const mcp = protectedResource({ resource, issuer, scopes: ['read', 'write'] });
const W1 = { type: 'workspace', id: 'w-1' } as const;

const key = (overrides: Partial<BearerApiKey> = {}): BearerApiKey => ({
	id: 'key-1',
	name: 'Laptop',
	scopes: ['read'],
	bound: null,
	...overrides,
});

/** Accounts that answer one fixed result for any bearer. */
const accountsAnswering = (
	answer: Awaited<ReturnType<BearerAccounts['authenticate']>> | Error,
): BearerAccounts => ({
	async authenticate() {
		if (answer instanceof Error) throw answer;
		return answer;
	},
});

const asKey = (apiKey: BearerApiKey) =>
	accountsAnswering({ via: 'apiKey', user: { id: 'user-1' }, apiKey });

async function issued(bound?: { type: string; id: string }) {
	const env = setup();
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo, grantId } = await env.oauth.approve(user, requestId, {
		scopes: ['read'],
		...(bound === undefined ? {} : { bound }),
	});
	const { access_token: token } = await env.oauth.exchangeCode(
		tokenRequest(codeOf(redirectTo)),
	);
	const callerOf = bearerCaller({
		accounts: accountsAnswering(null),
		oauth: env.oauth,
		resource: mcp,
	});
	return { ...env, user, grantId, token, callerOf };
}

async function refusedWith(answer: unknown, status: number) {
	expect(answer).toBeInstanceOf(Response);
	const response = answer as Response;
	expect(response.status).toBe(status);
	expect(response.headers.get('content-type')).toBe('application/json');
	expect(response.headers.get('cache-control')).toBe('no-store');
	return {
		body: (await response.json()) as { error: string; message: string },
		headers: response.headers,
	};
}

describe('bearerCaller: API keys', () => {
	it('answers an api-key caller with the key scopes and bound object', async () => {
		const callerOf = bearerCaller({
			accounts: asKey(key({ bound: W1 })),
			oauth: setup().oauth,
			resource: mcp,
		});
		expect(await callerOf(bearer('sl_anything'))).toEqual({
			kind: 'api-key',
			id: 'key-1',
			name: 'Laptop',
			userId: 'user-1',
			scopes: ['read'],
			authorizationDetails: [],
			bound: W1,
		});
	});

	it('gives an unscoped key every scope of the resource', async () => {
		const callerOf = bearerCaller({
			accounts: asKey(key({ scopes: null })),
			oauth: setup().oauth,
			resource: mcp,
		});
		const caller = await callerOf(bearer('sl_anything'));
		expect(caller).toMatchObject({ scopes: ['read', 'write'], bound: null });
	});

	it('refuses a session bearer with 401 unauthenticated and the challenge', async () => {
		const callerOf = bearerCaller({
			accounts: accountsAnswering({ via: 'session' }),
			oauth: setup().oauth,
			resource: mcp,
		});
		const { body, headers } = await refusedWith(
			await callerOf(bearer('a-session-token')),
			401,
		);
		expect(body.error).toBe('unauthenticated');
		expect(headers.get('www-authenticate')).toBe(mcp.challengeHeader());
	});
});

describe('bearerCaller: OAuth access tokens', () => {
	it('answers an oauth caller with the grant, the client name and the bound object', async () => {
		const { callerOf, token, user, grantId } = await issued(W1);
		expect(await callerOf(bearer(token))).toEqual({
			kind: 'oauth',
			id: grantId,
			name: 'Example client',
			userId: user.id,
			scopes: ['read'],
			authorizationDetails: [],
			bound: W1,
		});
	});

	it('names the caller by its client id once the client is gone', async () => {
		const { callerOf, token, store } = await issued();
		await store.deleteClient('client-1');
		const caller = await callerOf(bearer(token));
		if (caller instanceof Response) {
			// A store that drops the client's tokens with it refuses instead.
			expect(caller.status).toBe(401);
			return;
		}
		expect(caller.name).toBe('client-1');
	});

	it('refuses an unknown or revoked token with 401 invalid_token and the challenge', async () => {
		const { callerOf, token, oauth, user } = await issued();
		await oauth.grants.revokeAll(user);
		for (const sent of [token, 'not-a-token']) {
			const { body, headers } = await refusedWith(
				await callerOf(bearer(sent)),
				401,
			);
			expect(body.error).toBe('invalid_token');
			expect(headers.get('www-authenticate')).toBe(
				mcp.challengeHeader({ error: 'invalid_token' }),
			);
		}
	});

	it('refuses a token issued for another resource', async () => {
		const { oauth, token } = await issued();
		const callerOf = bearerCaller({
			accounts: accountsAnswering(null),
			oauth,
			resource: protectedResource({ resource: otherResource, issuer }),
		});
		const { body } = await refusedWith(await callerOf(bearer(token)), 401);
		expect(body.error).toBe('invalid_token');
	});
});

describe('bearerCaller: refusals', () => {
	it('refuses a request without a bearer with 401 unauthenticated, before any store read', async () => {
		let reads = 0;
		const callerOf = bearerCaller({
			accounts: {
				async authenticate() {
					reads += 1;
					return null;
				},
			},
			oauth: setup().oauth,
			resource: mcp,
		});
		for (const request of [
			new Request(resource),
			new Request(resource, { headers: { authorization: 'Basic eDp5' } }),
		]) {
			const { body, headers } = await refusedWith(await callerOf(request), 401);
			expect(body.error).toBe('unauthenticated');
			expect(headers.get('www-authenticate')).toBe(mcp.challengeHeader());
		}
		expect(reads).toBe(0);
	});

	it('answers 503 unavailable with Retry-After when a store fails', async () => {
		const callerOf = bearerCaller({
			accounts: accountsAnswering(new StoreFailure('down')),
			oauth: setup().oauth,
			resource: mcp,
		});
		const { body, headers } = await refusedWith(
			await callerOf(bearer('sl_anything')),
			503,
		);
		expect(body.error).toBe('unavailable');
		expect(headers.get('retry-after')).toBe('5');
	});

	it('answers 503 when the OAuth store fails', async () => {
		const callerOf = bearerCaller({
			accounts: accountsAnswering(null),
			oauth: {
				async authenticateRequest() {
					throw new StoreFailure('down');
				},
			},
			resource: mcp,
		});
		await refusedWith(await callerOf(bearer('x')), 503);
	});

	it('rejects with any other error', async () => {
		const callerOf = bearerCaller({
			accounts: accountsAnswering(new Error('bug')),
			oauth: setup().oauth,
			resource: mcp,
		});
		await expect(callerOf(bearer('x'))).rejects.toThrow('bug');
	});

	it('takes a janus() instance as its accounts', () => {
		const accounts: BearerAccounts = setup().auth;
		expect(accounts).toBeDefined();
	});
});
