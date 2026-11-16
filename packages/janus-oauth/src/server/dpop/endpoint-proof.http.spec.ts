import { describe, expect, it } from 'bun:test';
import { codeOf, issuer, query, tokenRequest } from '../../../test/flow';
import { createOAuthEndpoints } from '../../http/endpoints';
import { dpopSetup, tokenUrl } from './endpoint-proof.fixtures';

async function wired(nonce?: { secret: string }) {
	const env = await dpopSetup({}, nonce === undefined ? {} : { nonce });
	const endpoints = createOAuthEndpoints(env.oauth, { consentUrl: '/consent' });
	const post = async (proof: string[], overrides = {}) => {
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(env.user, requestId);
		const headers = new Headers({
			'content-type': 'application/x-www-form-urlencoded',
		});
		for (const value of proof) headers.append('dpop', value);
		return endpoints.token(
			new Request(tokenUrl, {
				method: 'POST',
				headers,
				body: new URLSearchParams(
					tokenRequest(codeOf(redirectTo), overrides) as Record<string, string>,
				),
			}),
		);
	};
	return { ...env, endpoints, post };
}

describe('token endpoint DPoP over HTTP', () => {
	it('answers a DPoP token for a proof against the public token URL', async () => {
		const env = await wired();
		expect(tokenUrl).toBe(`${issuer}/token`);
		const response = await env.post([await env.key.sign()]);
		expect(response.status).toBe(200);
		expect(await response.json()).toMatchObject({ token_type: 'DPoP' });
	});

	it('refuses two DPoP headers with 400 invalid_dpop_proof', async () => {
		const env = await wired();
		const response = await env.post([
			await env.key.sign(),
			await env.key.sign(),
		]);
		expect(response.status).toBe(400);
		expect(response.headers.get('www-authenticate')).toBeNull();
		expect(await response.json()).toMatchObject({
			error: 'invalid_dpop_proof',
		});
	});

	it('asks for a nonce, then accepts the proof that carries it', async () => {
		const env = await wired({ secret: 'a-long-enough-secret' });
		const first = await env.post([await env.key.sign()]);
		expect(first.status).toBe(400);
		expect(await first.json()).toMatchObject({ error: 'use_dpop_nonce' });
		const nonce = first.headers.get('dpop-nonce');
		expect(nonce).toBeString();
		const retry = await env.post([await env.key.sign({ nonce })]);
		expect(retry.status).toBe(200);
		expect(await retry.json()).toMatchObject({ token_type: 'DPoP' });
		const stale = await env.post([await env.key.sign({ nonce: 'old' })]);
		expect(stale.status).toBe(400);
		expect(stale.headers.get('dpop-nonce')).toBe(nonce);
	});
});
