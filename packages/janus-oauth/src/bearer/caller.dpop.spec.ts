import { describe, expect, it } from 'bun:test';
import { issuer, resource } from '../../test/flow';
import { protectedResource } from '../http/protected-resource';
import {
	boundSetup,
	proofFor,
	resourceRequest,
} from '../server/dpop/resource.fixtures';
import { type BearerAccounts, bearerCaller } from './caller';

const noKeys: BearerAccounts = { authenticate: async () => null };
const algorithms = ['ES256', 'EdDSA'] as const;

const mcp = (required = false) =>
	protectedResource({
		resource,
		issuer,
		scopes: ['read'],
		dpop: { algorithms, required },
	});

async function refusal(answer: unknown) {
	expect(answer).toBeInstanceOf(Response);
	const response = answer as Response;
	expect(response.status).toBe(401);
	return {
		response,
		body: (await response.json()) as { error: string },
		challenge: response.headers.get('www-authenticate') ?? '',
	};
}

describe('bearerCaller with DPoP', () => {
	it('answers an oauth caller for a bound token and its proof', async () => {
		const env = await boundSetup();
		const callerOf = bearerCaller({
			accounts: noKeys,
			oauth: env.oauth,
			resource: mcp(),
		});
		const proof = await proofFor(env.key, env.bound);
		expect(
			await callerOf(resourceRequest('DPoP', env.bound, [proof])),
		).toMatchObject({
			kind: 'oauth',
			userId: env.user.id,
			scopes: ['read', 'write'],
		});
	});

	it('challenges a bound token sent as a bearer with the DPoP scheme', async () => {
		const env = await boundSetup();
		const callerOf = bearerCaller({
			accounts: noKeys,
			oauth: env.oauth,
			resource: mcp(),
		});
		const { body, challenge } = await refusal(
			await callerOf(resourceRequest('Bearer', env.bound)),
		);
		expect(body.error).toBe('invalid_token');
		expect(challenge).toStartWith(
			'DPoP error="invalid_token", algs="ES256 EdDSA"',
		);
	});

	it('challenges a bad proof with invalid_dpop_proof, and no nonce', async () => {
		const env = await boundSetup();
		const callerOf = bearerCaller({
			accounts: noKeys,
			oauth: env.oauth,
			resource: mcp(),
		});
		const { body, challenge, response } = await refusal(
			await callerOf(resourceRequest('DPoP', env.bound)),
		);
		expect(body.error).toBe('invalid_dpop_proof');
		expect(challenge).toStartWith('DPoP error="invalid_dpop_proof"');
		expect(response.headers.get('dpop-nonce')).toBeNull();
	});

	it('answers use_dpop_nonce with the DPoP-Nonce header to retry with', async () => {
		const env = await boundSetup({ nonce: { secret: 'a-long-enough-secret' } });
		const callerOf = bearerCaller({
			accounts: noKeys,
			oauth: env.oauth,
			resource: mcp(),
		});
		const proof = await proofFor(env.key, env.bound);
		const { body, challenge, response } = await refusal(
			await callerOf(resourceRequest('DPoP', env.bound, [proof])),
		);
		expect(body.error).toBe('use_dpop_nonce');
		expect(challenge).toStartWith('DPoP error="use_dpop_nonce"');
		const nonce = response.headers.get('dpop-nonce');
		expect(nonce).toBeString();
		const retry = await proofFor(env.key, env.bound, { nonce });
		expect(
			await callerOf(resourceRequest('DPoP', env.bound, [retry])),
		).toMatchObject({ kind: 'oauth' });
	});

	it('takes a plain bearer token unless the resource requires DPoP', async () => {
		const env = await boundSetup();
		const optional = bearerCaller({
			accounts: noKeys,
			oauth: env.oauth,
			resource: mcp(),
		});
		expect(
			await optional(resourceRequest('Bearer', env.unbound)),
		).toMatchObject({ kind: 'oauth' });
		const required = bearerCaller({
			accounts: noKeys,
			oauth: env.oauth,
			resource: mcp(true),
		});
		const { body, challenge } = await refusal(
			await required(resourceRequest('Bearer', env.unbound)),
		);
		expect(body.error).toBe('invalid_token');
		expect(challenge).toStartWith('DPoP error="invalid_token"');
	});

	it('answers 401 unauthenticated with the DPoP challenge when required and nothing is sent', async () => {
		const env = await boundSetup();
		const callerOf = bearerCaller({
			accounts: noKeys,
			oauth: env.oauth,
			resource: mcp(true),
		});
		const { body, challenge } = await refusal(
			await callerOf(new Request(resource)),
		);
		expect(body.error).toBe('unauthenticated');
		expect(challenge).toStartWith('DPoP algs="ES256 EdDSA"');
	});
});
