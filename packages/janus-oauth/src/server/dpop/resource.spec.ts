import { describe, expect, it } from 'bun:test';
import { otherResource, resource } from '../../../test/flow';
import { holder } from './endpoint-proof.fixtures';
import { boundSetup, proofFor, resourceRequest } from './resource.fixtures';

const options = { resource };

describe('authenticateRequest with DPoP', () => {
	it('answers the principal, with the key, for a bound token and its proof', async () => {
		const env = await boundSetup();
		const proof = await proofFor(env.key, env.bound);
		const answer = await env.oauth.authenticateRequest(
			resourceRequest('DPoP', env.bound, [proof]),
			options,
		);
		expect(answer).toMatchObject({
			ok: { userId: env.user.id, clientId: 'client-1', jkt: env.key.jkt },
		});
	});

	it('reads the scheme case-insensitively', async () => {
		const env = await boundSetup();
		const proof = await proofFor(env.key, env.bound);
		const request = resourceRequest('DPoP', env.bound, [proof]);
		request.headers.set('authorization', `dpop ${env.bound}`);
		expect(
			await env.oauth.authenticateRequest(request, options),
		).toHaveProperty('ok');
	});

	it('ignores the query of the URL, as the proof names the URL without it', async () => {
		const env = await boundSetup();
		const proof = await proofFor(env.key, env.bound);
		const answer = await env.oauth.authenticateRequest(
			resourceRequest('DPoP', env.bound, [proof], `${resource}?cursor=2`),
			options,
		);
		expect(answer).toHaveProperty('ok');
	});

	it('reads a { method, url, headers } input, and authenticate answers the principal', async () => {
		const env = await boundSetup();
		const proof = await proofFor(env.key, env.bound);
		const request = resourceRequest('DPoP', env.bound, [proof]);
		const principal = await env.oauth.authenticate(
			{ method: request.method, url: request.url, headers: request.headers },
			options,
		);
		expect(principal?.jkt).toBe(env.key.jkt);
	});

	it('refuses a bound token sent as a bearer, and authenticate answers null', async () => {
		const env = await boundSetup();
		const request = resourceRequest('Bearer', env.bound);
		expect(await env.oauth.authenticateRequest(request, options)).toEqual({
			refused: { scheme: 'DPoP', error: 'invalid_token' },
		});
		expect(await env.oauth.authenticate(request, options)).toBeNull();
	});

	it('refuses an unbound token sent as DPoP', async () => {
		const env = await boundSetup();
		const proof = await proofFor(env.key, env.unbound);
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('DPoP', env.unbound, [proof]),
				options,
			),
		).toEqual({ refused: { scheme: 'DPoP', error: 'invalid_token' } });
	});

	it('accepts an unbound token as a bearer, with no key', async () => {
		const env = await boundSetup();
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('Bearer', env.unbound),
				options,
			),
		).toMatchObject({ ok: { jkt: null } });
	});

	it('refuses a bound token with no proof', async () => {
		const env = await boundSetup();
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('DPoP', env.bound),
				options,
			),
		).toMatchObject({
			refused: { scheme: 'DPoP', error: 'invalid_dpop_proof' },
		});
	});

	it('refuses several DPoP headers, even valid ones', async () => {
		const env = await boundSetup();
		const proofs = [
			await proofFor(env.key, env.bound),
			await proofFor(env.key, env.bound),
		];
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('DPoP', env.bound, proofs),
				options,
			),
		).toMatchObject({
			refused: { scheme: 'DPoP', error: 'invalid_dpop_proof' },
		});
	});

	it.each([
		['another token (ath)', { ath: 'AAAA' }],
		['another method (htm)', { htm: 'POST' }],
		['another URL (htu)', { htu: otherResource }],
		['no ath', { ath: undefined }],
	])('refuses a proof for %s', async (_name, claims) => {
		const env = await boundSetup();
		const proof = await proofFor(env.key, env.bound, claims);
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('DPoP', env.bound, [proof]),
				options,
			),
		).toMatchObject({
			refused: { scheme: 'DPoP', error: 'invalid_dpop_proof' },
		});
	});

	it('refuses a valid proof of another key', async () => {
		const env = await boundSetup();
		const other = await holder(env.clock.now());
		const proof = await proofFor(other, env.bound);
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('DPoP', env.bound, [proof]),
				options,
			),
		).toEqual({ refused: { scheme: 'DPoP', error: 'invalid_token' } });
	});

	it('refuses a proof used twice', async () => {
		const env = await boundSetup();
		const request = () =>
			proofFor(env.key, env.bound).then((p) =>
				resourceRequest('DPoP', env.bound, [p]),
			);
		const first = await request();
		expect(await env.oauth.authenticateRequest(first, options)).toHaveProperty(
			'ok',
		);
		expect(await env.oauth.authenticateRequest(first, options)).toMatchObject({
			refused: { scheme: 'DPoP', error: 'invalid_dpop_proof' },
		});
	});

	it('cannot check a proof of headers alone: refused', async () => {
		const env = await boundSetup();
		const proof = await proofFor(env.key, env.bound);
		const { headers } = resourceRequest('DPoP', env.bound, [proof]);
		expect(await env.oauth.authenticateRequest(headers, options)).toMatchObject(
			{
				refused: { scheme: 'DPoP', error: 'invalid_dpop_proof' },
			},
		);
	});

	it('names the scheme the token was sent with when it is unknown', async () => {
		const env = await boundSetup();
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('DPoP', 'nope'),
				options,
			),
		).toEqual({ refused: { scheme: 'DPoP', error: 'invalid_token' } });
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('Bearer', 'nope'),
				options,
			),
		).toEqual({ refused: { scheme: 'Bearer', error: 'invalid_token' } });
	});

	it('answers invalid_request, as a bearer, when no credentials are sent', async () => {
		const env = await boundSetup();
		expect(
			await env.oauth.authenticateRequest(new Request(resource), options),
		).toEqual({ refused: { scheme: 'Bearer', error: 'invalid_request' } });
	});

	it('refuses the DPoP scheme on a server without dpop, which binds nothing', async () => {
		const env = await boundSetup(null);
		const proof = await proofFor(env.key, env.unbound);
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('DPoP', env.unbound, [proof]),
				options,
			),
		).toEqual({ refused: { scheme: 'DPoP', error: 'invalid_token' } });
		expect(
			await env.oauth.authenticateRequest(
				resourceRequest('Bearer', env.unbound),
				options,
			),
		).toMatchObject({ ok: { jkt: null } });
	});
});
