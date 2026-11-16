import { describe, expect, it } from 'bun:test';
import { clientId, refused, tokenRequest } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { dpopClock, dpopOf, dpopSetup } from './endpoint-proof.fixtures';

describe('token endpoint DPoP: refresh', () => {
	const refresh = (token: string) => ({
		grant_type: 'refresh_token',
		refresh_token: token,
		client_id: clientId,
	});

	it('an unbound refresh token stays unbound when a proof comes with it', async () => {
		const env = await dpopSetup();
		const first = await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
		);
		const next = await env.oauth.exchange(
			refresh(first.refresh_token),
			null,
			dpopOf(await env.key.sign()),
		);
		expect(next.token_type).toBe('DPoP');
		expect(
			(await env.store.findAccessToken(hashOAuthSecret(next.access_token)))
				?.jkt,
		).toBe(env.key.jkt);
		expect(
			await env.store.findRefreshToken(hashOAuthSecret(next.refresh_token)),
		).not.toHaveProperty('jkt');
	});

	async function firstBound(drop: 'access' | 'refresh') {
		const { clock, replay } = dpopClock();
		const store = (await import('../../store/memory')).createMemoryOAuthStore();
		const env = await dpopSetup({ clock, store }, { replay });
		const first = await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
			dpopOf(await env.key.sign()),
		);
		const firstHash = hashOAuthSecret(first.refresh_token);
		const findAccess = store.findAccessToken.bind(store);
		const findRefresh = store.findRefreshToken.bind(store);
		store.findAccessToken = async (hash) => {
			const record = await findAccess(hash);
			if (record === null || drop !== 'access') return record;
			const { jkt: _dropped, ...rest } = record;
			return rest;
		};
		store.findRefreshToken = async (hash) => {
			const record = await findRefresh(hash);
			if (record === null || drop !== 'refresh' || hash === firstHash) {
				return record;
			}
			const { jkt: _dropped, ...rest } = record;
			return rest;
		};
		return { env, first };
	}

	for (const drop of ['access', 'refresh'] as const) {
		it(`a store that drops the ${drop} jkt is a TypeError after the rotation`, async () => {
			const { env, first } = await firstBound(drop);
			const error = await refused(
				env.oauth.exchange(
					refresh(first.refresh_token),
					null,
					dpopOf(await env.key.sign()),
				),
			);
			expect(error).toBeInstanceOf(TypeError);
			expect((error as Error).message).toContain(`bound ${drop} token`);
		});
	}
});
