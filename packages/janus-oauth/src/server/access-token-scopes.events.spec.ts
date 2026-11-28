import { describe, expect, it } from 'bun:test';
import {
	confidentialId,
	confidentialSecret,
	resource,
	setup,
} from '../../test/flow';
import { CLIENT_CREDENTIALS_GRANT } from '../store/types';
import {
	type AccessTokenScopesContext,
	narrowedAccessScopes,
} from './access-token-scopes';
import type { opened } from './access-token-scopes.fixtures';
import { openResources, request } from './client-credentials.fixtures';
import type { OAuthEvent } from './events';
import {
	exchangerId,
	policyOption,
	withExchanger,
} from './token-exchange/grant.fixtures';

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
