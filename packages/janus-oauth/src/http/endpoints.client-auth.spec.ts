import { describe, expect, it } from 'bun:test';
import {
	ada,
	basic,
	clientId,
	codeOf,
	confidentialId,
	issuer,
	query,
	tokenRequest,
} from '../../test/flow';
import { createOAuthEndpoints } from './endpoints';
import { form, get, wire } from './endpoints.fixtures';

async function confidentialCode(env: ReturnType<typeof wire>) {
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(
		query({ client_id: confidentialId }),
	);
	return codeOf((await env.oauth.approve(user, requestId)).redirectTo);
}

const body = (code: string) => {
	const { client_id: _, ...rest } = tokenRequest(code);
	return rest as Record<string, string>;
};

describe('token endpoint: client_secret_basic', () => {
	it('authenticates a confidential client from the Basic header, secret characters included', async () => {
		const env = wire();
		const code = await confidentialCode(env);
		const response = await env.endpoints.token(
			form(body(code), { authorization: basic() }),
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({ token_type: 'Bearer' });
	});

	it('answers 401 with WWW-Authenticate for a wrong secret', async () => {
		const env = wire();
		const code = await confidentialCode(env);
		const response = await env.endpoints.token(
			form(body(code), { authorization: basic(confidentialId, 'wrong') }),
		);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toStartWith('Basic');
		expect(await response.json()).toMatchObject({ error: 'invalid_client' });
		expect(env.errors).toEqual([
			'invalid_client: client authentication failed',
		]);
	});

	it('answers 401 for a confidential client that sends no Basic header', async () => {
		const env = wire();
		const code = await confidentialCode(env);
		const response = await env.endpoints.token(
			form({ ...body(code), client_id: confidentialId }),
		);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toStartWith('Basic');
		expect(await response.json()).toMatchObject({ error: 'invalid_client' });
	});

	it('refuses a Basic header it cannot read: another scheme, bad base64, no colon', async () => {
		const env = wire();
		const code = await confidentialCode(env);
		for (const authorization of [
			'Bearer abc',
			'Basic !!!',
			`Basic ${btoa('no-colon')}`,
			`Basic ${btoa(':only-secret')}`,
			'Basic ',
		]) {
			const response = await env.endpoints.token(
				form(body(code), { authorization }),
			);
			expect(response.status).toBe(401);
			expect(await response.json()).toMatchObject({ error: 'invalid_client' });
		}
		// none of them burned the code
		const ok = await env.endpoints.token(
			form(body(code), { authorization: basic() }),
		);
		expect(ok.status).toBe(200);
	});

	it('refuses a public client that sends a secret, and a secret in the body', async () => {
		const env = wire();
		await env.ready;
		const header = await env.endpoints.token(
			form(body('c'), { authorization: basic(clientId, 'secret') }),
		);
		expect(header.status).toBe(401);
		const inBody = await env.endpoints.token(
			form({ ...tokenRequest('c'), client_secret: 'secret' } as Record<
				string,
				string
			>),
		);
		expect(inBody.status).toBe(401);
		expect(await inBody.json()).toMatchObject({ error: 'invalid_client' });
	});

	it('authenticates the revocation endpoint the same way', async () => {
		const env = wire();
		const code = await confidentialCode(env);
		const tokens = (await (
			await env.endpoints.token(form(body(code), { authorization: basic() }))
		).json()) as { refresh_token: string };
		const revocation = {
			token: tokens.refresh_token,
			client_id: confidentialId,
		};
		const refused = await env.endpoints.revoke(form(revocation));
		expect(refused.status).toBe(401);
		const wrong = await env.endpoints.revoke(
			form(revocation, { authorization: basic(confidentialId, 'x') }),
		);
		expect(wrong.status).toBe(401);
		const ok = await env.endpoints.revoke(
			form(revocation, { authorization: basic() }),
		);
		expect(ok.status).toBe(200);
	});

	it('announces both methods in the metadata', async () => {
		const env = wire();
		const meta = (await (
			await env.endpoints.metadata(
				get('/.well-known/oauth-authorization-server'),
			)
		).json()) as Record<string, unknown>;
		expect(meta['token_endpoint_auth_methods_supported']).toEqual([
			'none',
			'client_secret_basic',
		]);
		expect(meta['revocation_endpoint_auth_methods_supported']).toEqual([
			'none',
			'client_secret_basic',
		]);
		expect('introspection_endpoint_auth_methods_supported' in meta).toBe(false);
	});
});

describe('registration endpoint: confidential clients', () => {
	it('answers the secret once, no-store, and the stored client holds only a hash', async () => {
		const env = wire();
		const response = await env.endpoints.register?.(
			new Request(`${issuer}/register`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					redirect_uris: ['https://chat.example.test/cb'],
					token_endpoint_auth_method: 'client_secret_basic',
				}),
			}),
		);
		expect(response?.status).toBe(201);
		expect(response?.headers.get('cache-control')).toBe('no-store');
		const answer = (await response?.json()) as Record<string, string>;
		expect(answer['client_secret']).toBeString();
		const stored = await env.store.findClient(answer['client_id'] ?? '');
		expect(JSON.stringify(stored)).not.toContain(
			answer['client_secret'] ?? 'x',
		);
	});
});

describe('introspection requires a confidential client', () => {
	function introspecting(allow: boolean) {
		const env = wire();
		const calls: string[] = [];
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/c',
			introspection: {
				authorize: (_request, client) => {
					calls.push(client.id);
					return allow ? { resources: [] } : false;
				},
			},
		});
		const call = (headers: Record<string, string> = {}) =>
			endpoints.introspect?.(form({ token: 'x' }, headers));
		return { env, endpoints, calls, call };
	}

	it('answers 401 without a Basic header, with a public client or a wrong secret; authorize is not called', async () => {
		const { env, calls, call } = introspecting(true);
		await env.ready;
		for (const headers of [
			{},
			{ authorization: basic(clientId, '') },
			{ authorization: basic(clientId, 'anything') },
			{ authorization: basic(confidentialId, 'wrong') },
			{ authorization: 'Bearer rs' },
		]) {
			const response = await call(headers);
			expect(response?.status).toBe(401);
			expect(response?.headers.get('www-authenticate')).toStartWith('Basic');
		}
		expect(calls).toEqual([]);
	});

	it('calls authorize with the authenticated client, then introspects', async () => {
		const { env, calls, call } = introspecting(true);
		await env.ready;
		const response = await call({ authorization: basic() });
		expect(response?.status).toBe(200);
		expect(await response?.json()).toEqual({ active: false });
		expect(calls).toEqual([confidentialId]);
	});

	it('still lets authorize refuse an authenticated client', async () => {
		const { env, call } = introspecting(false);
		await env.ready;
		const response = await call({ authorization: basic() });
		expect(response?.status).toBe(401);
	});

	it('announces client_secret_basic as its only method', async () => {
		const { endpoints } = introspecting(true);
		const meta = (await (
			await endpoints.metadata(get('/.well-known/oauth-authorization-server'))
		).json()) as Record<string, unknown>;
		expect(meta['introspection_endpoint_auth_methods_supported']).toEqual([
			'client_secret_basic',
		]);
	});
});
