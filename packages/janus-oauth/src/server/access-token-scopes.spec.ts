import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import { deviceParams, deviceSetup, pollParams } from '../../test/device';
import {
	ada,
	clientId,
	codeOf,
	confidentialId,
	confidentialSecret,
	query,
	refreshOf,
	refused,
	resource,
	setup,
	tokenRequest,
	withRefresh,
} from '../../test/flow';
import { createMemorySigningKeys } from '../keys/memory';
import { rotateSigningKeys } from '../keys/rotate';
import { hashOAuthSecret } from '../secrets';
import { CLIENT_CREDENTIALS_GRANT } from '../store/types';
import {
	type AccessTokenScopesContext,
	narrowedAccessScopes,
} from './access-token-scopes';
import { openResources, request } from './client-credentials.fixtures';
import type { OAuthEvent } from './events';
import { refreshRequest } from './refresh.fixtures';
import {
	exchangerId,
	policyOption,
	withExchanger,
} from './token-exchange/grant.fixtures';

const onlyRead = () => ['read'];

async function issueCode(env: Awaited<ReturnType<typeof opened>>) {
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo, grantId } = await env.oauth.approve(env.user, requestId, {
		scopes: ['read', 'write'],
	});
	const answer = withRefresh(
		await env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo))),
	);
	return { answer, grantId };
}

async function opened(
	scopes: (
		context: AccessTokenScopesContext,
	) => readonly string[] | Promise<readonly string[]>,
) {
	const env = setup({ accessTokens: { scopes } });
	await env.ready;
	const user = await env.auth.create(ada);
	return { ...env, user };
}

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
});

function countInserts(store: { insertAccessToken: (r: never) => unknown }) {
	const original = store.insertAccessToken.bind(store);
	const state = { inserted: 0 };
	store.insertAccessToken = (record: never) => {
		state.inserted += 1;
		return original(record);
	};
	return state;
}

describe('accessTokens.scopes hook: refusals and edges', () => {
	it('stores no token and burns the code on a refusal', async () => {
		const env = await opened(() => ['read', 'admin']);
		const inserts = countInserts(env.store as never);
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(env.user, requestId, {
			scopes: ['read'],
		});
		const request = tokenRequest(codeOf(redirectTo));
		await refused(env.oauth.exchangeCode(request));
		expect(inserts.inserted).toBe(0);
		expect(await refused(env.oauth.exchangeCode(request))).toMatchObject({
			code: 'invalid_grant',
		});
	});

	it('leaves the refresh token valid and unrotated when a refresh is refused', async () => {
		let refuse = false;
		const env = await opened(() => {
			if (refuse) throw new Error('hook down');
			return ['read'];
		});
		const { answer } = await issueCode(env);
		const inserts = countInserts(env.store as never);
		refuse = true;
		await expect(
			env.oauth.exchange(refreshRequest(answer.refresh_token)),
		).rejects.toThrow('hook down');
		expect(inserts.inserted).toBe(0);
		refuse = false;
		const again = await env.oauth.exchange(
			refreshRequest(answer.refresh_token),
		);
		expect(again.scope).toBe('read');
	});

	it('answers invalid_scope on a refresh with an empty result, leaving the refresh token valid', async () => {
		let result: string[] = ['read'];
		const env = await opened(() => result);
		const { answer } = await issueCode(env);
		result = [];
		expect(
			await refused(env.oauth.exchange(refreshRequest(answer.refresh_token))),
		).toMatchObject({ code: 'invalid_scope' });
		result = ['write'];
		expect(
			(await env.oauth.exchange(refreshRequest(answer.refresh_token))).scope,
		).toBe('write');
	});

	it('rejects a hook that does not return an array of strings', async () => {
		for (const bad of ['read', undefined, ['read', 1], { 0: 'read' }]) {
			const env = await opened((() => bad) as never);
			const { requestId } = await env.oauth.authorize(query());
			const { redirectTo } = await env.oauth.approve(env.user, requestId, {
				scopes: ['read'],
			});
			const error = await refused(
				env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo))),
			);
			expect(error).toBeInstanceOf(TypeError);
			expect((error as Error).message).toBe(
				'createOAuthServer: accessTokens.scopes must return an array of scopes',
			);
		}
	});

	it('lets the hook own error through and stores nothing', async () => {
		const env = await opened(() => {
			throw new Error('rights service down');
		});
		const inserts = countInserts(env.store as never);
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(env.user, requestId, {
			scopes: ['read'],
		});
		await expect(
			env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo))),
		).rejects.toThrow('rights service down');
		expect(inserts.inserted).toBe(0);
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

describe('accessTokens.scopes hook: client credentials and events', () => {
	async function clientCredentialsEnv(
		scopes: Parameters<typeof opened>[0],
		defaultScopes = ['read', 'write'],
	) {
		const seen: OAuthEvent[] = [];
		const env = setup({
			clientCredentials: true,
			resources: openResources,
			defaultResource: resource,
			accessTokens: { scopes },
			events: (e) => void seen.push(e),
		});
		await env.ready;
		const client = await env.store.findClient(confidentialId);
		if (client === null) throw new Error('fixture client missing');
		await env.store.upsertClient({
			...client,
			grantTypes: [CLIENT_CREDENTIALS_GRANT] as never,
			allowedScopes: ['read', 'write'],
			defaultScopes,
		});
		return { ...env, seen };
	}
	const creds = { clientId: confidentialId, clientSecret: confidentialSecret };

	it('is given subjectType client, narrows the token and emits the narrowed scopes', async () => {
		const contexts: AccessTokenScopesContext[] = [];
		const env = await clientCredentialsEnv((context) => {
			contexts.push(context);
			return ['read'];
		});
		const answer = await env.oauth.exchange(request(), creds);
		expect(answer.scope).toBe('read');
		expect(contexts).toEqual([
			{
				subject: confidentialId,
				subjectType: 'client',
				clientId: confidentialId,
				audience: resource,
				scopes: ['read', 'write'],
			},
		]);
		expect(env.seen.at(-1)).toMatchObject({
			type: 'oauth.token.issued',
			data: { scopes: ['read'] },
		});
	});

	it('is not called when the token has no scope', async () => {
		let calls = 0;
		const hook = () => {
			calls += 1;
			return ['read'];
		};
		const context = {
			subject: 'u',
			clientId: 'c',
			audience: 'a',
			scopes: [],
		};
		expect(await narrowedAccessScopes(hook, context)).toEqual([]);
		expect(calls).toBe(0);
	});

	it('emits the narrowed scopes on a token exchange', async () => {
		const seen: OAuthEvent[] = [];
		const env = await withExchanger(
			setup({
				events: (e) => void seen.push(e),
				tokenExchange: policyOption(),
				accessTokens: {
					scopes: (context) =>
						context.clientId === exchangerId ? ['read'] : context.scopes,
				},
			}),
		);
		const { token } = await env.issue();
		await env.exchange(token);
		expect(
			seen.find((e) => e.type === 'oauth.token.exchanged')?.data['scopes'],
		).toEqual(['read']);
	});
});
