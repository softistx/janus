import { describe, expect, it } from 'bun:test';
import { confidentialId, refused, resource } from '../../test/flow';
import { CLIENT_CREDENTIALS_GRANT } from '../store/types';
import { creds, openResources, request } from './client-credentials.fixtures';
import { dpopOf, dpopSetup, holder } from './dpop/endpoint-proof.fixtures';

describe('client_credentials grant: DPoP', () => {
	async function bound(dpopBound: boolean) {
		const env = await dpopSetup({
			clientCredentials: true,
			resources: openResources,
			defaultResource: resource,
		});
		const client = await env.store.findClient(confidentialId);
		if (client === null) throw new Error('fixture client missing');
		await env.store.upsertClient({
			...client,
			grantTypes: [CLIENT_CREDENTIALS_GRANT],
			allowedScopes: ['read'],
			defaultScopes: ['read'],
			...(dpopBound ? { dpopBoundAccessTokens: true } : {}),
		});
		return env;
	}

	it('binds the token to the proof key', async () => {
		const env = await bound(false);
		const key = await holder(env.clock.now());
		const tokens = await env.oauth.exchange(
			request(),
			creds,
			dpopOf(await key.sign()),
		);
		expect(tokens.token_type).toBe('DPoP');
		expect(
			await env.oauth.introspect({ token: tokens.access_token }),
		).toMatchObject({ cnf: { jkt: key.jkt } });
	});

	it('requires a proof from a client registered for DPoP-bound tokens', async () => {
		const env = await bound(true);
		expect(await refused(env.oauth.exchange(request(), creds))).toMatchObject({
			code: 'invalid_dpop_proof',
		});
		const key = await holder(env.clock.now());
		expect(
			(await env.oauth.exchange(request(), creds, dpopOf(await key.sign())))
				.token_type,
		).toBe('DPoP');
	});
});
