import { describe, expect, it } from 'bun:test';
import { clientId, issuer } from '../../test/flow';
import { approvedCode, codeBody, form, get, wire } from './endpoints.fixtures';

describe('token', () => {
	it('answers the tokens as JSON, no-store, from a form body', async () => {
		const env = wire();
		const code = await approvedCode(env);
		const response = await env.endpoints.token(form(codeBody(code)));
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(response.headers.get('pragma')).toBe('no-cache');
		expect(response.headers.get('content-type')).toBe('application/json');
		expect(await response.json()).toMatchObject({
			token_type: 'Bearer',
			scope: 'read write',
			expires_in: 3600,
		});
	});

	it('rotates a refresh token', async () => {
		const env = wire();
		const code = await approvedCode(env);
		const first = (await (
			await env.endpoints.token(form(codeBody(code)))
		).json()) as { refresh_token: string };
		const response = await env.endpoints.token(
			form({
				grant_type: 'refresh_token',
				refresh_token: first.refresh_token,
				client_id: clientId,
			}),
		);
		expect(response.status).toBe(200);
		expect(await response.json()).toHaveProperty('refresh_token');
	});

	it('refuses JSON and other media types: a token request is a form', async () => {
		const env = wire();
		const code = await approvedCode(env);
		for (const type of ['application/json', 'text/plain', '']) {
			const response = await env.endpoints.token(
				new Request(`${issuer}/token`, {
					method: 'POST',
					headers: type === '' ? {} : { 'content-type': type },
					body: JSON.stringify(codeBody(code)),
				}),
			);
			expect(response.status).toBe(400);
			expect(await response.json()).toMatchObject({ error: 'invalid_request' });
		}
	});

	it('ignores the query string: parameters travel in the body only', async () => {
		const env = wire();
		const code = await approvedCode(env);
		const response = await env.endpoints.token(
			new Request(`${issuer}/token?${new URLSearchParams(codeBody(code))}`, {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: '',
			}),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ error: 'invalid_request' });
	});

	it('refuses a body that is too large or repeats a parameter', async () => {
		const { endpoints } = wire();
		const large = await endpoints.token(
			new Request(`${issuer}/token`, {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: `grant_type=authorization_code&junk=${'a'.repeat(20_000)}`,
			}),
		);
		expect(large.status).toBe(400);
		const twice = await endpoints.token(
			new Request(`${issuer}/token`, {
				method: 'POST',
				headers: { 'content-type': 'application/x-www-form-urlencoded' },
				body: 'grant_type=refresh_token&grant_type=authorization_code',
			}),
		);
		expect(twice.status).toBe(400);
		expect(await twice.json()).toMatchObject({ error: 'invalid_request' });
	});

	it('answers an unsupported or missing grant_type as RFC 6749 §5.2 says', async () => {
		const { endpoints } = wire();
		const unsupported = await endpoints.token(
			form({ grant_type: 'password', client_id: clientId }),
		);
		expect(unsupported.status).toBe(400);
		expect(await unsupported.json()).toMatchObject({
			error: 'unsupported_grant_type',
		});
		const missing = await endpoints.token(form({ client_id: clientId }));
		expect(await missing.json()).toMatchObject({ error: 'invalid_request' });
	});

	it('answers a spent code as a uniform invalid_grant, 400, no-store', async () => {
		const env = wire();
		const code = await approvedCode(env);
		await env.endpoints.token(form(codeBody(code)));
		const response = await env.endpoints.token(form(codeBody(code)));
		expect(response.status).toBe(400);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(await response.json()).toEqual({
			error: 'invalid_grant',
			error_description:
				'the authorization grant is invalid, expired or revoked',
		});
	});

	it('does not leak why a refresh token failed: every cause has the same body, and onError has the detail', async () => {
		const env = wire();
		const code = await approvedCode(env);
		const issued = (await (
			await env.endpoints.token(form(codeBody(code)))
		).json()) as { refresh_token: string };
		const refresh = (token: string, client = clientId) =>
			env.endpoints.token(
				form({
					grant_type: 'refresh_token',
					refresh_token: token,
					client_id: client,
				}),
			);
		const bodies = [
			await (await refresh('never-issued')).json(), // unknown
			await (await refresh(issued.refresh_token, 'client-2')).json(), // other client
		];
		await refresh(issued.refresh_token); // rotates it
		bodies.push(await (await refresh(issued.refresh_token)).json()); // reused: revokes the grant
		bodies.push(await (await refresh(issued.refresh_token)).json()); // grant revoked
		for (const body of bodies) {
			expect(body).toEqual(bodies[0]);
		}
		expect(env.errors.filter((e) => e.startsWith('invalid_grant')).length).toBe(
			4,
		);
		expect(new Set(env.errors).size).toBeGreaterThan(2);
	});

	it('refuses client authentication in the Authorization header: 401 with WWW-Authenticate', async () => {
		const env = wire();
		const code = await approvedCode(env);
		const response = await env.endpoints.token(
			form(codeBody(code), { authorization: `Basic ${btoa('client:secret')}` }),
		);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toStartWith('Basic');
		expect(await response.json()).toMatchObject({ error: 'invalid_client' });
	});

	it('answers an unknown client in the body as 400, since no header authentication was tried', async () => {
		const env = wire();
		const code = await approvedCode(env);
		const response = await env.endpoints.token(
			form({ ...codeBody(code), client_id: 'nobody' }),
		);
		expect(response.status).toBe(400);
		expect(response.headers.get('www-authenticate')).toBeNull();
	});

	it('refuses GET with 405 and Allow: POST', async () => {
		const { endpoints } = wire();
		const response = await endpoints.token(get('/token'));
		expect(response.status).toBe(405);
		expect(response.headers.get('allow')).toBe('POST');
	});
});
