import { describe, expect, it } from 'bun:test';
import { OAuthError } from '@softistx/janus-oauth';
import { collect, rejection } from '../test/collect';
import { instrumentOAuth } from './oauth';
import {
	clientId,
	confidentialId,
	query,
	redirectUri,
	resource,
	setup,
} from './oauth.fixtures';

const spanOf = (spans: readonly { name: string }[], name: string) =>
	spans.find((s) => s.name === name) as
		| { status: string; attributes: Record<string, unknown> }
		| undefined;

describe('instrumentOAuth()', () => {
	it('traces /authorize with the client, the resource and par=false', async () => {
		const { oauth } = await setup();
		const traced = instrumentOAuth(oauth);
		const { spans } = await collect(async () => {
			await traced.authorize(query());
		});
		const authorize = spanOf(spans, 'oauth.authorize');
		expect(authorize?.status).toBe('ok');
		expect(authorize?.attributes['oauth.client.id']).toBe(clientId);
		expect(authorize?.attributes['oauth.resource']).toBe(resource);
		expect(authorize?.attributes['oauth.par']).toBe(false);
		expect(authorize?.attributes['oauth.dpop']).toBe(false);
	});

	it('answers a refusal unchanged, the span ok, with oauth.error', async () => {
		const { oauth } = await setup();
		const traced = instrumentOAuth(oauth);
		let thrown: unknown;
		const { spans } = await collect(async () => {
			thrown = await rejection(
				traced.authorize(query({ code_challenge: undefined })),
			);
		});
		expect(thrown).toBeInstanceOf(OAuthError);
		const authorize = spanOf(spans, 'oauth.authorize');
		expect(authorize?.status).toBe('ok');
		expect(authorize?.attributes['oauth.error']).toBe('invalid_request');
	});

	it('takes the grant type, and the client from the credentials', async () => {
		const { oauth } = await setup();
		const traced = instrumentOAuth(oauth);
		const { spans, logs } = await collect(async () => {
			await rejection(
				traced.exchange(
					{
						grant_type: 'authorization_code',
						code: 'c0de-never-written',
						redirect_uri: redirectUri,
						resource,
						code_verifier: 'v'.repeat(64),
					},
					{ clientId: confidentialId, clientSecret: 'wrong-secret' },
				),
			);
		});
		const token = spanOf(spans, 'oauth.token');
		expect(token?.attributes['oauth.grant_type']).toBe('authorization_code');
		expect(token?.attributes['oauth.client.id']).toBe(confidentialId);
		expect(token?.attributes['oauth.error']).toBe('invalid_client');
		expect(token?.status).toBe('ok');
		const refused = logs.find((l) => l.name === 'oauth.client.refused');
		expect(refused?.severity).toBe('warn');
		const written = JSON.stringify([spans, logs]);
		expect(written).not.toContain('wrong-secret');
		expect(written).not.toContain('c0de-never-written');
	});

	it('marks a pushed request par and traces /par and /revoke', async () => {
		const { oauth } = await setup({ pushedAuthorizationRequests: {} });
		const traced = instrumentOAuth(oauth);
		const { spans } = await collect(async () => {
			await traced.pushAuthorizationRequest(query());
			await traced.revoke({ token: 'tok-never-written', client_id: clientId });
		});
		expect(spanOf(spans, 'oauth.par')?.attributes['oauth.par']).toBe(true);
		const revoke = spanOf(spans, 'oauth.revoke');
		expect(revoke?.status).toBe('ok');
		expect(JSON.stringify(spans)).not.toContain('tok-never-written');
	});

	it('fails the span for what is not an OAuthError', async () => {
		const { oauth } = await setup();
		const broken = {
			...oauth,
			authorize: (_params: unknown) => Promise.reject(new Error('store down')),
		};
		const { spans } = await collect(async () => {
			await rejection(instrumentOAuth(broken).authorize(query()));
		});
		expect(spanOf(spans, 'oauth.authorize')?.status).toBe('error');
	});

	it('adds the application attributes, and drops a throw of them', async () => {
		const { oauth } = await setup();
		const { spans } = await collect(async () => {
			await instrumentOAuth(oauth, {
				attributes: ({ clientId: id }) => ({ 'app.tenant': `t-${id}` }),
			}).authorize(query());
			await instrumentOAuth(oauth, {
				attributes: () => {
					throw new Error('no');
				},
			}).authorize(query());
		});
		expect(spanOf(spans, 'oauth.authorize')?.attributes['app.tenant']).toBe(
			`t-${clientId}`,
		);
		expect(spans.filter((s) => s.name === 'oauth.authorize')).toHaveLength(2);
	});

	it('keeps the server otherwise unchanged', async () => {
		const { oauth } = await setup();
		const traced = instrumentOAuth(oauth);
		expect(traced.issuer).toBe(oauth.issuer);
		expect(traced.scopes).toEqual(oauth.scopes);
	});

	it('warns on a refused DPoP proof, and flags dpop and par', async () => {
		const { oauth } = await setup();
		const stub = {
			...oauth,
			exchange: (_p: unknown, _c: unknown, _d: unknown) =>
				Promise.reject(new OAuthError('invalid_dpop_proof', 'bad proof')),
		};
		const { spans, logs } = await collect(async () => {
			await rejection(
				instrumentOAuth(stub).exchange(
					{ grant_type: 'authorization_code', request_uri: 'urn:x:1' },
					undefined,
					{ proof: 'proof-never-written' },
				),
			);
		});
		const token = spanOf(spans, 'oauth.token');
		expect(token?.attributes['oauth.dpop']).toBe(true);
		expect(token?.attributes['oauth.par']).toBe(true);
		expect(logs.find((l) => l.name === 'oauth.dpop.refused')?.severity).toBe(
			'warn',
		);
		expect(JSON.stringify([spans, logs])).not.toContain('proof-never-written');
	});

	it('fails the span on temporarily_unavailable', async () => {
		const { oauth } = await setup();
		const stub = {
			...oauth,
			authorize: (_p: unknown) =>
				Promise.reject(new OAuthError('temporarily_unavailable', 'later')),
		};
		const { spans } = await collect(async () => {
			await rejection(instrumentOAuth(stub).authorize(query()));
		});
		expect(spanOf(spans, 'oauth.authorize')?.status).toBe('error');
	});

	it('logs oauth.request.denied on deny', async () => {
		const { oauth } = await setup();
		const stub = {
			...oauth,
			deny: (_p: unknown) => Promise.resolve('https://x'),
		};
		const { logs } = await collect(async () => {
			await instrumentOAuth(stub).deny(query());
		});
		expect(logs.find((l) => l.name === 'oauth.request.denied')).toBeDefined();
	});
});
