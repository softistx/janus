import { describe, expect, it } from 'bun:test';
import { clientId, issuer } from '../server/flow.fixtures';
import { approved, codeBody, form, get, wire } from './endpoints.fixtures';

describe('revoke (RFC 7009)', () => {
	async function issued() {
		const env = wire();
		const code = await approved(env);
		const tokens = (await (
			await env.endpoints.token(form(codeBody(code)))
		).json()) as { access_token: string; refresh_token: string };
		return { env, tokens };
	}
	const revoking = (body: Record<string, string>) =>
		new Request(`${issuer}/revoke`, {
			method: 'POST',
			headers: { 'content-type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams(body),
		});

	it('answers 200 with an empty body, and the token no longer works', async () => {
		const { env, tokens } = await issued();
		const response = await env.endpoints.revoke(
			revoking({ token: tokens.refresh_token, client_id: clientId }),
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(await response.text()).toBe('');
		const again = await env.endpoints.token(
			form({
				grant_type: 'refresh_token',
				refresh_token: tokens.refresh_token,
				client_id: clientId,
			}),
		);
		expect(again.status).toBe(400);
	});

	it('answers 200 for an unknown token, and for another client, without revoking', async () => {
		const { env, tokens } = await issued();
		expect(
			(
				await env.endpoints.revoke(
					revoking({ token: 'never-issued', client_id: clientId }),
				)
			).status,
		).toBe(200);
		expect(
			(
				await env.endpoints.revoke(
					revoking({ token: tokens.refresh_token, client_id: 'client-2' }),
				)
			).status,
		).toBe(200);
		const still = await env.endpoints.token(
			form({
				grant_type: 'refresh_token',
				refresh_token: tokens.refresh_token,
				client_id: clientId,
			}),
		);
		expect(still.status).toBe(200);
	});

	it('requires client_id', async () => {
		const { env, tokens } = await issued();
		const response = await env.endpoints.revoke(
			revoking({ token: tokens.refresh_token }),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ error: 'invalid_request' });
	});

	it('requires a token, a form body and POST', async () => {
		const { env } = await issued();
		expect(
			(await env.endpoints.revoke(revoking({ client_id: clientId }))).status,
		).toBe(400);
		const json = await env.endpoints.revoke(
			new Request(`${issuer}/revoke`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{"token":"x","client_id":"client-1"}',
			}),
		);
		expect(json.status).toBe(400);
		const wrong = await env.endpoints.revoke(get('/revoke'));
		expect(wrong.status).toBe(405);
		expect(wrong.headers.get('allow')).toBe('POST');
	});
});
