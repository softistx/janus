import { describe, expect, it } from 'bun:test';
import { protectedResource } from './protected-resource';

const mcp = protectedResource({
	resource: 'https://api.example.test/mcp',
	issuer: 'https://id.example.test',
	scopes: ['read', 'write'],
});
const metadataUrl =
	'https://api.example.test/.well-known/oauth-protected-resource/mcp';

describe('protectedResource', () => {
	it('serves RFC 9728 metadata at the path the resource implies', async () => {
		expect(mcp.metadataUrl).toBe(metadataUrl);
		const response = await mcp.metadata(new Request(metadataUrl));
		expect(response.status).toBe(200);
		expect(response.headers.get('access-control-allow-origin')).toBe('*');
		expect(await response.json()).toEqual({
			resource: 'https://api.example.test/mcp',
			authorization_servers: ['https://id.example.test'],
			scopes_supported: ['read', 'write'],
			bearer_methods_supported: ['header'],
		});
	});

	it('uses the bare well-known path for a root resource, and omits empty scopes', async () => {
		const root = protectedResource({
			resource: 'https://api.example.test',
			issuer: 'https://id.example.test',
		});
		expect(root.metadataUrl).toBe(
			'https://api.example.test/.well-known/oauth-protected-resource',
		);
		const body = (await (
			await root.metadata(new Request(root.metadataUrl))
		).json()) as Record<string, unknown>;
		expect('scopes_supported' in body).toBe(false);
	});

	it('answers its scopes without repeats, and none when none were given', () => {
		expect(
			protectedResource({
				resource: 'https://api.example.test/mcp',
				issuer: 'https://id.example.test',
				scopes: ['read', 'write', 'read'],
			}).scopes,
		).toEqual(['read', 'write']);
		expect(
			protectedResource({
				resource: 'https://api.example.test',
				issuer: 'https://id.example.test',
			}).scopes,
		).toEqual([]);
	});

	it('answers 404 elsewhere and 405 for other methods', async () => {
		expect(
			(
				await mcp.metadata(
					new Request(
						'https://api.example.test/.well-known/oauth-protected-resource',
					),
				)
			).status,
		).toBe(404);
		const post = await mcp.metadata(
			new Request(metadataUrl, { method: 'POST' }),
		);
		expect(post.status).toBe(405);
		expect(post.headers.get('allow')).toBe('GET');
	});

	it('challenges with a 401 naming the metadata and the scopes', () => {
		const response = mcp.challenge();
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toBe(
			`Bearer resource_metadata="${metadataUrl}", scope="read write"`,
		);
		expect(response.headers.get('cache-control')).toBe('no-store');
	});

	it('names invalid_token and narrows the scopes on request', () => {
		const response = mcp.challenge({
			error: 'invalid_token',
			description: 'the token "expired"',
			scopes: ['read'],
		});
		expect(response.headers.get('www-authenticate')).toBe(
			`Bearer error="invalid_token", error_description="the token \\"expired\\"", resource_metadata="${metadataUrl}", scope="read"`,
		);
	});

	it('keeps a description to printable ASCII, so the header is always valid', () => {
		const response = mcp.challenge({
			error: 'invalid_token',
			description: 'caf\u00e9 \u20ac\r\nx: y\u0000',
		});
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toContain(
			'error_description="caf     x: y "',
		);
	});

	it('answers 403 insufficient_scope with the scopes needed', () => {
		const response = mcp.insufficientScope(['write', 'write', 'admin']);
		expect(response.status).toBe(403);
		expect(response.headers.get('www-authenticate')).toBe(
			`Bearer error="insufficient_scope", scope="write admin", resource_metadata="${metadataUrl}"`,
		);
	});

	it('refuses a bad resource or issuer at wiring', () => {
		expect(() =>
			protectedResource({
				resource: 'http://api.example.test',
				issuer: 'https://i.example.test',
			}),
		).toThrow(TypeError);
		expect(() =>
			protectedResource({
				resource: 'https://api.example.test/#x',
				issuer: 'https://i.example.test',
			}),
		).toThrow(TypeError);
		expect(() =>
			protectedResource({
				resource: 'https://api.example.test',
				issuer: 'nope',
			}),
		).toThrow(TypeError);
	});
});
