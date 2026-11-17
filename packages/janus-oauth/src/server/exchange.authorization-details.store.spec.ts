import { describe, expect, it } from 'bun:test';
import { clientId, redirectUri, refused, tokenRequest } from '../../test/flow';
import { createMemoryOAuthStore } from '../store/memory';
import type { OAuthStore } from '../store/types';
import {
	consented,
	detailsSetup,
	payment,
	plainId,
} from './authorization-details.fixtures';

/** A store that forgets the details of what `forget` names, as a careless third-party adapter would. */
function forgetting(forget: 'code' | 'access' | 'refresh'): OAuthStore {
	const base = createMemoryOAuthStore();
	const strip = <T extends { authorizationDetails?: unknown }>(record: T) => {
		const { authorizationDetails: _gone, ...rest } = record;
		return rest;
	};
	return Object.assign(Object.create(base), {
		insertOAuthCode: (code: Parameters<OAuthStore['insertOAuthCode']>[0]) =>
			base.insertOAuthCode(forget === 'code' ? strip(code) : code),
		insertAccessToken: (
			token: Parameters<OAuthStore['insertAccessToken']>[0],
		) => base.insertAccessToken(forget === 'access' ? strip(token) : token),
		insertRefreshToken: (
			token: Parameters<OAuthStore['insertRefreshToken']>[0],
		) => base.insertRefreshToken(forget === 'refresh' ? strip(token) : token),
	});
}

async function withStore(forget: 'code' | 'access' | 'refresh') {
	const store = forgetting(forget);
	const env = await detailsSetup({ store });
	// `setup` stored its clients in its own store: move them to the one under test.
	const now = env.clock.now();
	for (const id of [clientId, plainId]) {
		await store.upsertClient({
			id,
			name: id,
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: now,
			expiresAt: null,
			authorizationDetailsTypes: ['payment', 'account'],
		});
	}
	return env;
}

describe('a store that drops authorization details at the token endpoint', () => {
	for (const [forget, what] of [
		['code', 'an authorization code'],
		['access', 'an access token'],
		['refresh', 'a refresh token'],
	] as const) {
		it(`is a TypeError for ${what}, naming the store and no value`, async () => {
			const env = await withStore(forget);
			const { code } = await consented(env, { details: [payment] });
			const error = await refused(env.oauth.exchange(tokenRequest(code)));
			expect(error).toBeInstanceOf(TypeError);
			const message = (error as TypeError).message;
			expect(message).toContain(`authorizationDetails of ${what}`);
			expect(message).not.toContain('12.5');
		});
	}

	it('costs nothing, and throws nothing, when no detail is involved', async () => {
		const env = await withStore('access');
		const { code } = await consented(env, { details: [] });
		expect(await env.oauth.exchange(tokenRequest(code))).toHaveProperty(
			'access_token',
		);
	});
});
