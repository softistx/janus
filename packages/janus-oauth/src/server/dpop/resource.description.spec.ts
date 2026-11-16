import { describe, expect, it } from 'bun:test';
import { issuer, otherResource, resource } from '../../../test/flow';
import { bearerCaller } from '../../bearer/caller';
import { protectedResource } from '../../http/protected-resource';
import { holder } from './endpoint-proof.fixtures';
import { boundSetup, proofFor, resourceRequest } from './resource.fixtures';

const options = { resource };

const mcp = protectedResource({
	resource,
	issuer,
	scopes: ['read'],
	dpop: { algorithms: ['ES256', 'EdDSA'], required: false },
});

/** The refusal `authenticateRequest` answers for `request`. */
async function refusalOf(
	env: Awaited<ReturnType<typeof boundSetup>>,
	request: Request | Headers,
) {
	const answer = await env.oauth.authenticateRequest(request, options);
	if (!('refused' in answer)) throw new Error('expected a refusal');
	return answer.refused;
}

describe('the description of a refused DPoP proof at a resource', () => {
	it.each([
		['htm', { htm: 'POST' }, 'htm does not match'],
		['htu', { htu: otherResource }, 'htu does not match'],
		['ath', { ath: 'AAAA' }, 'ath does not match the access token'],
		[
			'a missing ath',
			{ ath: undefined },
			'ath does not match the access token',
		],
		['an old iat', { iat: 1 }, 'the proof is too old'],
		['a future iat', { iat: 4_000_000_000 }, 'the proof is from the future'],
		['a missing jti', { jti: '' }, 'the proof has no jti'],
	])('names the failed check for %s', async (_name, claims, description) => {
		const env = await boundSetup();
		const proof = await proofFor(env.key, env.bound, claims);
		expect(
			await refusalOf(env, resourceRequest('DPoP', env.bound, [proof])),
		).toEqual({
			scheme: 'DPoP',
			error: 'invalid_dpop_proof',
			description,
		});
	});

	it('names a proof that is not a JWT', async () => {
		const env = await boundSetup();
		expect(
			await refusalOf(env, resourceRequest('DPoP', env.bound, ['not-a-jwt'])),
		).toMatchObject({ description: 'the proof is not a JWT' });
	});

	it('names a replay', async () => {
		const env = await boundSetup();
		const request = resourceRequest('DPoP', env.bound, [
			await proofFor(env.key, env.bound),
		]);
		expect(
			await env.oauth.authenticateRequest(request, options),
		).toHaveProperty('ok');
		expect(await refusalOf(env, request)).toMatchObject({
			description: 'the proof was already used',
		});
	});

	it('names several proofs', async () => {
		const env = await boundSetup();
		const proofs = [
			await proofFor(env.key, env.bound),
			await proofFor(env.key, env.bound),
		];
		expect(
			await refusalOf(env, resourceRequest('DPoP', env.bound, proofs)),
		).toMatchObject({
			description: 'the request has more than one DPoP proof',
		});
	});

	it('names a missing proof', async () => {
		const env = await boundSetup();
		expect(
			await refusalOf(env, resourceRequest('DPoP', env.bound)),
		).toMatchObject({ description: 'the request has no DPoP proof' });
	});

	it('names a request whose method and URL are unknown', async () => {
		const env = await boundSetup();
		const proof = await proofFor(env.key, env.bound);
		const { headers } = resourceRequest('DPoP', env.bound, [proof]);
		expect(await refusalOf(env, headers)).toMatchObject({
			description:
				'the request has no method or URL to check the proof against',
		});
	});

	it('gives none to a refusal that is not about the proof', async () => {
		const env = await boundSetup();
		const other = await holder(env.clock.now());
		const proof = await proofFor(other, env.bound);
		const refused = await refusalOf(
			env,
			resourceRequest('DPoP', env.bound, [proof]),
		);
		expect(refused).toEqual({ scheme: 'DPoP', error: 'invalid_token' });
	});

	it('carries the description into the challenge, quoted', async () => {
		const env = await boundSetup();
		const caller = bearerCaller({
			accounts: { authenticate: async () => null },
			oauth: env.oauth,
			resource: mcp,
		});
		const proof = await proofFor(env.key, env.bound, { htm: 'POST' });
		const response = (await caller(
			resourceRequest('DPoP', env.bound, [proof]),
		)) as Response;
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toStartWith(
			'DPoP error="invalid_dpop_proof", error_description="htm does not match", algs=',
		);
	});

	it('never echoes the proof, the token, the URL or the key', async () => {
		const env = await boundSetup();
		const caller = bearerCaller({
			accounts: { authenticate: async () => null },
			oauth: env.oauth,
			resource: mcp,
		});
		const bad = [
			{ htu: otherResource },
			{ ath: 'AAAA' },
			{ htm: 'POST' },
			{ iat: 1 },
		];
		for (const claims of bad) {
			const proof = await proofFor(env.key, env.bound, claims);
			const request = resourceRequest('DPoP', env.bound, [proof]);
			const refused = await refusalOf(env, request);
			const response = (await caller(
				resourceRequest('DPoP', env.bound, [
					await proofFor(env.key, env.bound, claims),
				]),
			)) as Response;
			const text = [
				JSON.stringify(refused),
				response.headers.get('www-authenticate') ?? '',
				await response.text(),
			].join('\n');
			for (const secret of [proof, env.bound, env.key.jkt, otherResource]) {
				expect(text).not.toContain(secret);
			}
			expect(text).not.toContain('client-1');
		}
	});
});
