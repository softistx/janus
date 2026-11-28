import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import { deviceParams, deviceSetup, pollParams } from '../../test/device';
import {
	ada,
	clientId,
	codeOf,
	query,
	refreshOf,
	refused,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import { createMemorySigningKeys } from '../keys/memory';
import { rotateSigningKeys } from '../keys/rotate';
import { hashOAuthSecret } from '../secrets';
import type { AccessTokenScopesContext } from './access-token-scopes';
import { issueCode, onlyRead, opened } from './access-token-scopes.fixtures';
import { refreshRequest } from './refresh.fixtures';
import {
	exchangerId,
	policyOption,
	withExchanger,
} from './token-exchange/grant.fixtures';

describe('accessTokens.scopes hook', () => {
	it('narrows the token and the answer on a code exchange, and passes the context before claims', async () => {
		const seen: AccessTokenScopesContext[] = [];
		const env = await opened((context) => {
			seen.push(context);
			return ['read'];
		});
		const { answer } = await issueCode(env);
		expect(answer.scope).toBe('read');
		expect(
			(await env.store.findAccessToken(hashOAuthSecret(answer.access_token)))
				?.scopes,
		).toEqual(['read']);
		expect(seen).toEqual([
			{
				subject: env.user.id,
				clientId,
				audience: resource,
				scopes: ['read', 'write'],
			},
		]);
	});

	it('narrows a JWT access token scope claim', async () => {
		const keys = createMemorySigningKeys();
		const env = setup({
			accessTokens: { format: 'jwt', keys, scopes: onlyRead },
		});
		await rotateSigningKeys(keys, {
			now: env.clock.now(),
			lead: '1h',
			retireAfter: '2h',
			alg: 'ES256',
		});
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(user, requestId, {
			scopes: ['read', 'write'],
		});
		const answer = await env.oauth.exchangeCode(
			tokenRequest(codeOf(redirectTo)),
		);
		expect(decodeJwt(answer.access_token)['scope']).toBe('read');
		expect(answer.scope).toBe('read');
	});

	it('awaits an async hook', async () => {
		const env = await opened(async () => ['write']);
		expect((await issueCode(env)).answer.scope).toBe('write');
	});

	it('keeps the original grant as the upper bound on refresh, so a later refresh can re-widen', async () => {
		let allowed = ['read'];
		const seen: AccessTokenScopesContext[] = [];
		const env = await opened((context) => {
			seen.push(context);
			return allowed;
		});
		const { answer } = await issueCode(env);
		expect(answer.scope).toBe('read');
		const narrow = await env.oauth.exchange(
			refreshRequest(answer.refresh_token),
		);
		expect(narrow.scope).toBe('read');
		expect(seen.at(-1)?.scopes).toEqual(['read', 'write']);
		allowed = ['read', 'write'];
		const wide = await env.oauth.exchange(refreshRequest(refreshOf(narrow)));
		expect(wide.scope).toBe('read write');
		expect(
			(await env.store.findRefreshToken(hashOAuthSecret(refreshOf(wide))))
				?.scopes,
		).toEqual(['read', 'write']);
	});

	it('runs on the device code exchange', async () => {
		const env = await deviceSetup({ accessTokens: { scopes: onlyRead } });
		const asked = await env.oauth.authorizeDevice(deviceParams());
		await env.oauth.approveDevice(env.user, asked.user_code);
		env.clock.advance(6_000);
		const tokens = await env.oauth.exchangeDeviceCode(
			pollParams(asked.device_code),
		);
		expect(tokens.scope).toBe('read');
	});

	it('runs on the token exchange', async () => {
		const env = await withExchanger(
			setup({
				tokenExchange: policyOption(),
				accessTokens: {
					scopes: (context) =>
						context.clientId === exchangerId ? ['read'] : context.scopes,
				},
			}),
		);
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		expect(answer.scope).toBe('read');
		expect(
			(await env.store.findAccessToken(hashOAuthSecret(answer.access_token)))
				?.scopes,
		).toEqual(['read']);
	});

	it('refuses a result that is not a subset, as a server error, and stores no token', async () => {
		const env = await opened(() => ['read', 'admin']);
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(env.user, requestId, {
			scopes: ['read'],
		});
		const error = await refused(
			env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo))),
		);
		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toBe(
			"createOAuthServer: accessTokens.scopes cannot widen the granted scopes: 'admin' was not granted",
		);
	});

	it('answers invalid_scope for an empty result', async () => {
		const env = await opened(() => []);
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(env.user, requestId, {
			scopes: ['read'],
		});
		expect(
			await refused(env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo)))),
		).toMatchObject({ code: 'invalid_scope' });
	});

	it('leaves the scopes alone when the hook is absent', async () => {
		const env = setup();
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(user, requestId, {
			scopes: ['read', 'write'],
		});
		const answer = await env.oauth.exchangeCode(
			tokenRequest(codeOf(redirectTo)),
		);
		expect(answer.scope).toBe('read write');
	});

	it('must be a function', () => {
		expect(() => setup({ accessTokens: { scopes: 'read' as never } })).toThrow(
			new TypeError(
				'createOAuthServer: accessTokens.scopes must be a function',
			),
		);
	});
	it('de-duplicates and orders the result', async () => {
		const env = await opened(() => ['write', 'read', 'write']);
		expect((await issueCode(env)).answer.scope).toBe('read write');
	});

	it('shows the claims and the tokenResponse hooks the narrowed scopes', async () => {
		const claimed: (readonly string[])[] = [];
		const answered: (readonly string[])[] = [];
		const keys = createMemorySigningKeys();
		const env = setup({
			accessTokens: {
				format: 'jwt',
				keys,
				scopes: onlyRead,
				claims: (context) => {
					claimed.push(context.scopes);
					return {};
				},
			},
			tokenResponse: (context) => {
				answered.push(context.scopes);
				return undefined;
			},
		});
		await rotateSigningKeys(keys, {
			now: env.clock.now(),
			lead: '1h',
			retireAfter: '2h',
			alg: 'ES256',
		});
		await env.ready;
		const user = await env.auth.create(ada);
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(user, requestId, {
			scopes: ['read', 'write'],
		});
		await env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo)));
		expect(claimed).toEqual([['read']]);
		expect(answered).toEqual([['read']]);
	});

	it('introspects the narrowed scope', async () => {
		const env = await opened(onlyRead);
		const { answer } = await issueCode(env);
		expect(
			await env.oauth.introspect({ token: answer.access_token }),
		).toMatchObject({
			active: true,
			scope: 'read',
		});
	});
});
