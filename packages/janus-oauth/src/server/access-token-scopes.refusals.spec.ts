import { describe, expect, it } from 'bun:test';
import { codeOf, query, refused, tokenRequest } from '../../test/flow';
import {
	countInserts,
	issueCode,
	opened,
} from './access-token-scopes.fixtures';
import { refreshRequest } from './refresh.fixtures';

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
});
