import { describe, expect, it } from 'bun:test';
import { clientId } from '../../../test/flow';
import { createOAuthEndpoints } from '../../http/endpoints';
import { hashOAuthSecret } from '../../secrets';
import { dpopSetup } from './endpoint-proof.fixtures';

const parUrl = 'https://id.example.test/par';

async function wired(nonce?: { secret: string }) {
	const env = await dpopSetup(
		{ pushedAuthorizationRequests: {} },
		nonce === undefined ? {} : { nonce },
	);
	const endpoints = createOAuthEndpoints(env.oauth, { consentUrl: '/consent' });
	const post = (proofs: string[]) => {
		const headers = new Headers({
			'content-type': 'application/x-www-form-urlencoded',
		});
		for (const value of proofs) headers.append('dpop', value);
		return endpoints.pushedAuthorizationRequest?.(
			new Request(parUrl, {
				method: 'POST',
				headers,
				body: new URLSearchParams({
					response_type: 'code',
					client_id: clientId,
					redirect_uri: 'https://client.example.test/callback',
					resource: 'https://api.example.test/mcp',
					scope: 'read',
					code_challenge: 'w1TpKUdYE9hUAcNSeeSRFioHDxfUxuHho_JHAfZ_vDM',
					code_challenge_method: 'S256',
				}),
			}),
		) as Promise<Response>;
	};
	return { ...env, post };
}

describe('/par DPoP over HTTP', () => {
	it('binds the pushed request to the proof key', async () => {
		const env = await wired();
		const response = await env.post([await env.key.sign({ htu: parUrl })]);
		expect(response.status).toBe(201);
		const { request_uri } = (await response.json()) as { request_uri: string };
		const secret = request_uri.slice(
			'urn:ietf:params:oauth:request_uri:'.length,
		);
		const record = await env.store.findAuthorizationRequest(
			`par:${hashOAuthSecret(secret)}`,
		);
		expect(record).toMatchObject({ dpopJkt: env.key.jkt });
	});

	it('refuses comma-joined DPoP headers with 400 invalid_dpop_proof', async () => {
		const env = await wired();
		const proof = await env.key.sign({ htu: parUrl });
		const response = await env.post([proof, proof]);
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({
			error: 'invalid_dpop_proof',
		});
	});

	it('asks for a nonce with a DPoP-Nonce header, then accepts it', async () => {
		const env = await wired({ secret: 'a-long-enough-secret' });
		const first = await env.post([await env.key.sign({ htu: parUrl })]);
		expect(first.status).toBe(400);
		expect(await first.json()).toMatchObject({ error: 'use_dpop_nonce' });
		const nonce = first.headers.get('dpop-nonce');
		expect(nonce).toBeString();
		const retry = await env.post([await env.key.sign({ htu: parUrl, nonce })]);
		expect(retry.status).toBe(201);
	});
});
