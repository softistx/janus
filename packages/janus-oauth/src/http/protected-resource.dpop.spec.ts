import { describe, expect, it } from 'bun:test';
import { protectedResource } from './protected-resource';

const base = {
	resource: 'https://api.example.test/mcp',
	issuer: 'https://id.example.test',
	scopes: ['read'],
};
const metadataUrl =
	'https://api.example.test/.well-known/oauth-protected-resource/mcp';
const algorithms = ['ES256', 'EdDSA'] as const;

describe('protectedResource with dpop', () => {
	it('is unchanged without dpop: no DPoP in the metadata or the challenge', async () => {
		const mcp = protectedResource(base);
		expect(mcp.dpop).toBeNull();
		const body = (await (
			await mcp.metadata(new Request(metadataUrl))
		).json()) as Record<string, unknown>;
		expect(body).not.toHaveProperty('dpop_signing_alg_values_supported');
		expect(body).not.toHaveProperty('dpop_bound_access_tokens_required');
		expect(mcp.challengeHeader()).not.toContain('DPoP');
	});

	it('publishes the algorithms and whether DPoP is required (RFC 9728)', async () => {
		const mcp = protectedResource({ ...base, dpop: { algorithms } });
		const body = await (await mcp.metadata(new Request(metadataUrl))).json();
		expect(body).toMatchObject({
			dpop_signing_alg_values_supported: ['ES256', 'EdDSA'],
			dpop_bound_access_tokens_required: false,
		});
		const required = protectedResource({
			...base,
			dpop: { algorithms, required: true },
		});
		expect(
			await (await required.metadata(new Request(metadataUrl))).json(),
		).toMatchObject({ dpop_bound_access_tokens_required: true });
		expect(required.dpop).toEqual({ algorithms, required: true });
	});

	it('offers both schemes in the first challenge when DPoP is optional', () => {
		const mcp = protectedResource({ ...base, dpop: { algorithms } });
		expect(mcp.challengeHeader()).toBe(
			`Bearer resource_metadata="${metadataUrl}", scope="read", DPoP algs="ES256 EdDSA"`,
		);
		expect(mcp.challengeHeader({ error: 'invalid_token' })).toBe(
			`Bearer error="invalid_token", resource_metadata="${metadataUrl}", scope="read"`,
		);
	});

	it('challenges with the DPoP scheme alone when it is required', () => {
		const mcp = protectedResource({
			...base,
			dpop: { algorithms, required: true },
		});
		expect(mcp.challengeHeader()).toBe(
			`DPoP algs="ES256 EdDSA", resource_metadata="${metadataUrl}", scope="read"`,
		);
		expect(mcp.challenge().headers.get('www-authenticate')).toBe(
			mcp.challengeHeader(),
		);
	});

	it('challenges a DPoP refusal with its error and the algorithms', () => {
		const mcp = protectedResource({ ...base, dpop: { algorithms } });
		expect(
			mcp.challengeHeader({ scheme: 'DPoP', error: 'invalid_dpop_proof' }),
		).toBe(
			`DPoP error="invalid_dpop_proof", algs="ES256 EdDSA", resource_metadata="${metadataUrl}", scope="read"`,
		);
	});

	it('answers insufficient_scope with the scheme of the token', () => {
		const mcp = protectedResource({ ...base, dpop: { algorithms } });
		expect(
			mcp.insufficientScope(['write']).headers.get('www-authenticate'),
		).toBe(
			`Bearer error="insufficient_scope", scope="write", resource_metadata="${metadataUrl}"`,
		);
		expect(
			mcp.insufficientScope(['write'], 'DPoP').headers.get('www-authenticate'),
		).toBe(
			`DPoP error="insufficient_scope", algs="ES256 EdDSA", scope="write", resource_metadata="${metadataUrl}"`,
		);
	});

	it('refuses an empty or unknown algorithm list at wiring', () => {
		expect(() =>
			protectedResource({ ...base, dpop: { algorithms: [] } }),
		).toThrow('dpop.algorithms must not be empty');
		expect(() =>
			protectedResource({
				...base,
				// biome-ignore lint/suspicious/noExplicitAny: the point is a value the types refuse
				dpop: { algorithms: ['RS256'] as any },
			}),
		).toThrow('unknown algorithm "RS256"');
	});
});
