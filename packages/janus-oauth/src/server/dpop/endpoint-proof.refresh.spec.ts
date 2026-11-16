import { describe, expect, it } from 'bun:test';
import {
	codeOf,
	confidentialId,
	confidentialSecret,
	query,
	refused,
	tokenRequest,
} from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { dpopOf, dpopSetup, holder } from './endpoint-proof.fixtures';

const refresh = (token: string, clientId = 'client-1') => ({
	grant_type: 'refresh_token',
	refresh_token: token,
	client_id: clientId,
});

async function bound() {
	const env = await dpopSetup();
	const first = await env.oauth.exchange(
		tokenRequest(await env.newCode()),
		null,
		dpopOf(await env.key.sign()),
	);
	return { ...env, first };
}

describe('token endpoint DPoP: refresh of a public client', () => {
	it('rotates with a proof of the same key; the successor inherits the jkt', async () => {
		const env = await bound();
		const next = await env.oauth.exchange(
			refresh(env.first.refresh_token),
			null,
			dpopOf(await env.key.sign()),
		);
		expect(next.token_type).toBe('DPoP');
		const successor = await env.store.findRefreshToken(
			hashOAuthSecret(next.refresh_token),
		);
		expect(successor?.jkt).toBe(env.key.jkt);
		const access = await env.store.findAccessToken(
			hashOAuthSecret(next.access_token),
		);
		expect(access?.jkt).toBe(env.key.jkt);
	});

	it('refuses another key with invalid_dpop_proof, rotating nothing', async () => {
		const env = await bound();
		const other = await holder(env.clock.now());
		expect(
			await refused(
				env.oauth.exchange(
					refresh(env.first.refresh_token),
					null,
					dpopOf(await other.sign()),
				),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
		const still = await env.oauth.exchange(
			refresh(env.first.refresh_token),
			null,
			dpopOf(await env.key.sign()),
		);
		expect(still.token_type).toBe('DPoP');
	});

	it('refuses no proof with invalid_grant, rotating nothing', async () => {
		const env = await bound();
		for (const dpop of [undefined, dpopOf(null)]) {
			expect(
				await refused(
					env.oauth.exchange(refresh(env.first.refresh_token), null, dpop),
				),
			).toMatchObject({ code: 'invalid_grant' });
		}
		const record = await env.store.findRefreshToken(
			hashOAuthSecret(env.first.refresh_token),
		);
		expect(record?.rotatedAt).toBeNull();
	});
});

describe('token endpoint DPoP: refresh of a confidential client', () => {
	it('keeps the refresh token unbound and binds each access token to that call', async () => {
		const env = await dpopSetup();
		const { requestId } = await env.oauth.authorize(
			query({ client_id: confidentialId }),
		);
		const { redirectTo } = await env.oauth.approve(env.user, requestId);
		const credentials = {
			clientId: confidentialId,
			clientSecret: confidentialSecret,
		};
		const first = await env.oauth.exchange(
			tokenRequest(codeOf(redirectTo), { client_id: confidentialId }),
			credentials,
			dpopOf(await env.key.sign()),
		);
		expect(first.token_type).toBe('DPoP');
		const record = await env.store.findRefreshToken(
			hashOAuthSecret(first.refresh_token),
		);
		expect(record).not.toHaveProperty('jkt');

		const other = await holder(env.clock.now());
		const next = await env.oauth.exchange(
			refresh(first.refresh_token, confidentialId),
			credentials,
			dpopOf(await other.sign()),
		);
		expect(next.token_type).toBe('DPoP');
		expect(
			(await env.store.findAccessToken(hashOAuthSecret(next.access_token)))
				?.jkt,
		).toBe(other.jkt);
		// without a proof the same unbound refresh token gives a Bearer token
		const plain = await env.oauth.exchange(
			refresh(next.refresh_token, confidentialId),
			credentials,
		);
		expect(plain.token_type).toBe('Bearer');
	});
});
