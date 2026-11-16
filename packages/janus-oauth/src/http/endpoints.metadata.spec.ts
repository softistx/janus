import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { issuer, resource, setup } from '../../test/flow';
import { createMemoryDPoPReplayCache } from '../dpop/replay';
import { DEVICE_GRANT } from '../store/types';
import { createOAuthEndpoints } from './endpoints';
import { deviceWire } from './endpoints.device.fixtures';
import { get, wire } from './endpoints.fixtures';

describe('metadata (RFC 8414)', () => {
	it('serves the document at the well-known path, with the issuer verbatim', async () => {
		const { endpoints } = wire();
		const response = await endpoints.metadata(
			get('/.well-known/oauth-authorization-server'),
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('application/json');
		expect(response.headers.get('access-control-allow-origin')).toBe('*');
		expect(await response.json()).toEqual({
			issuer,
			authorization_endpoint: `${issuer}/authorize`,
			token_endpoint: `${issuer}/token`,
			registration_endpoint: `${issuer}/register`,
			revocation_endpoint: `${issuer}/revoke`,
			scopes_supported: ['read', 'write'],
			response_types_supported: ['code'],
			response_modes_supported: ['query'],
			grant_types_supported: ['authorization_code', 'refresh_token'],
			token_endpoint_auth_methods_supported: ['none', 'client_secret_basic'],
			revocation_endpoint_auth_methods_supported: [
				'none',
				'client_secret_basic',
			],
			code_challenge_methods_supported: ['S256'],
			authorization_response_iss_parameter_supported: true,
			client_id_metadata_document_supported: false,
		});
	});

	it('lists the declared authorization detail types, and omits the member when there are none (RFC 9396 §10.1)', async () => {
		const schema = z.object({ type: z.string() });
		const { endpoints } = wire({
			resources: {
				[resource]: {
					scopes: [],
					authorizationDetails: { payment: { schema }, account: { schema } },
				},
			},
		});
		const read = async (e: typeof endpoints) =>
			(await (
				await e.metadata(get('/.well-known/oauth-authorization-server'))
			).json()) as Record<string, unknown>;
		expect(
			(await read(endpoints))['authorization_details_types_supported'],
		).toEqual(['account', 'payment']);
		expect((await read(endpoints))['scopes_supported']).toEqual([]);
		expect(
			'authorization_details_types_supported' in (await read(wire().endpoints)),
		).toBe(false);
	});

	it('leaves registration_endpoint out when registration is off, and announces metadata documents', async () => {
		const { endpoints } = wire({
			registration: { metadataDocuments: true },
		});
		const body = (await (
			await endpoints.metadata(get('/.well-known/oauth-authorization-server'))
		).json()) as Record<string, unknown>;
		expect('registration_endpoint' in body).toBe(false);
		expect(body['client_id_metadata_document_supported']).toBe(true);
		expect(endpoints.register).toBeUndefined();
		expect(endpoints.routes.map((r) => r.path)).not.toContain('/register');
	});

	it('inserts a path issuer after the well-known prefix, and refuses any other path', async () => {
		const env = setup({ issuer: 'https://id.example.test/tenant-a' });
		const endpoints = createOAuthEndpoints(env.oauth, { consentUrl: '/c' });
		expect(endpoints.urls.metadata).toBe(
			'https://id.example.test/.well-known/oauth-authorization-server/tenant-a',
		);
		expect(endpoints.urls.token).toBe('https://id.example.test/tenant-a/token');
		const ok = await endpoints.metadata(new Request(endpoints.urls.metadata));
		expect(((await ok.json()) as { issuer: string }).issuer).toBe(
			'https://id.example.test/tenant-a',
		);
		for (const path of [
			'/.well-known/oauth-authorization-server',
			'/.well-known/oauth-authorization-server/tenant-b',
		]) {
			expect((await endpoints.metadata(get(path))).status).toBe(404);
		}
	});

	it('answers a method other than GET with 405 and Allow', async () => {
		const { endpoints } = wire();
		const response = await endpoints.metadata(
			new Request(`${issuer}/.well-known/oauth-authorization-server`, {
				method: 'POST',
			}),
		);
		expect(response.status).toBe(405);
		expect(response.headers.get('allow')).toBe('GET');
	});

	it('lists its routes with method and pathname', () => {
		const { endpoints } = wire();
		expect(endpoints.routes.map((r) => `${r.method} ${r.path}`)).toEqual([
			'GET /.well-known/oauth-authorization-server',
			'GET /authorize',
			'POST /token',
			'POST /revoke',
			'POST /register',
		]);
	});

	it('takes endpoint paths and absolute URLs, and refuses a bad one at wiring', () => {
		const env = setup();
		const endpoints = createOAuthEndpoints(env.oauth, {
			consentUrl: '/c',
			endpoints: {
				authorize: '/oauth/authorize',
				token: 'https://tok.example.test/t',
			},
		});
		expect(endpoints.urls.authorize).toBe(`${issuer}/oauth/authorize`);
		expect(endpoints.urls.token).toBe('https://tok.example.test/t');
		expect(() =>
			createOAuthEndpoints(env.oauth, {
				consentUrl: '/c',
				endpoints: { token: 'http://tok.example.test/t' },
			}),
		).toThrow(TypeError);
		expect(() => createOAuthEndpoints(env.oauth, { consentUrl: '' })).toThrow(
			TypeError,
		);
	});

	it('announces the endpoint and the grant only when the option is set', async () => {
		const { endpoints } = await deviceWire();
		const body = (await (
			await endpoints.metadata(get('/.well-known/oauth-authorization-server'))
		).json()) as Record<string, unknown>;
		expect(body['device_authorization_endpoint']).toBe(
			`${issuer}/device_authorization`,
		);
		expect(body['grant_types_supported']).toEqual([
			'authorization_code',
			'refresh_token',
			DEVICE_GRANT,
		]);
	});

	it('announces the pushed authorization request endpoint only when the option is set', async () => {
		const document = async (overrides: Parameters<typeof wire>[0]) =>
			(await (
				await wire(overrides).endpoints.metadata(
					get('/.well-known/oauth-authorization-server'),
				)
			).json()) as Record<string, unknown>;
		const off = await document({});
		expect(off['pushed_authorization_request_endpoint']).toBeUndefined();
		expect(off['require_pushed_authorization_requests']).toBeUndefined();

		const on = await document({ pushedAuthorizationRequests: {} });
		expect(on['pushed_authorization_request_endpoint']).toBe(`${issuer}/par`);
		expect(on['require_pushed_authorization_requests']).toBeUndefined();

		const required = await document({
			pushedAuthorizationRequests: { required: true },
		});
		expect(required['pushed_authorization_request_endpoint']).toBe(
			`${issuer}/par`,
		);
		expect(required['require_pushed_authorization_requests']).toBe(true);
	});

	it('lists the proof algorithms only when dpop is set', async () => {
		const document = async (overrides: Parameters<typeof wire>[0]) =>
			(await (
				await wire(overrides).endpoints.metadata(
					get('/.well-known/oauth-authorization-server'),
				)
			).json()) as Record<string, unknown>;
		expect(
			(await document({}))['dpop_signing_alg_values_supported'],
		).toBeUndefined();
		const replay = createMemoryDPoPReplayCache();
		expect(
			(await document({ dpop: { replay } }))[
				'dpop_signing_alg_values_supported'
			],
		).toEqual(['ES256', 'EdDSA']);
		expect(
			(await document({ dpop: { replay, algorithms: ['PS256', 'ES384'] } }))[
				'dpop_signing_alg_values_supported'
			],
		).toEqual(['PS256', 'ES384']);
	});
});
