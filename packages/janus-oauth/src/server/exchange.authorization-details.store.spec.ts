import { describe, expect, it } from 'bun:test';
import {
	clientId,
	redirectUri,
	refreshOf,
	refused,
	resource,
	tokenRequest,
} from '../../test/flow';
import { createMemoryOAuthStore } from '../store/memory';
import type { OAuthStore } from '../store/types';
import {
	consented,
	detailsSetup,
	payment,
	plainId,
} from './authorization-details.fixtures';

type Forgotten = 'access' | 'refresh' | 'rotate';

/** `record` without its details: what a careless third-party adapter keeps. */
function stripped<T extends { readonly authorizationDetails?: unknown }>(
	record: T,
): Omit<T, 'authorizationDetails'> {
	const { authorizationDetails: _gone, ...rest } = record;
	return rest;
}

/** A store that forgets the details of what `forget` names. */
function forgetting(forget: Forgotten): OAuthStore {
	const base = createMemoryOAuthStore();
	return {
		...base,
		insertAccessToken: (token) =>
			base.insertAccessToken(forget === 'access' ? stripped(token) : token),
		insertRefreshToken: (token) =>
			base.insertRefreshToken(forget === 'refresh' ? stripped(token) : token),
		rotateRefreshToken: (currentHash, pair, now) =>
			base.rotateRefreshToken(
				currentHash,
				forget === 'rotate'
					? { ...pair, refreshToken: stripped(pair.refreshToken) }
					: pair,
				now,
			),
	};
}

async function withStore(forget: Forgotten) {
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

	it('is a TypeError when the rotation of a refresh token drops them', async () => {
		const env = await withStore('rotate');
		const { code } = await consented(env, { details: [payment] });
		const first = await env.oauth.exchange(tokenRequest(code));
		const error = await refused(
			env.oauth.exchange({
				grant_type: 'refresh_token',
				refresh_token: refreshOf(first),
				client_id: clientId,
				resource,
			}),
		);
		expect(error).toBeInstanceOf(TypeError);
		const message = (error as TypeError).message;
		expect(message).toContain('authorizationDetails of a refresh token');
		expect(message).not.toContain('12.5');
	});

	it('costs nothing, and throws nothing, when no detail is involved', async () => {
		const env = await withStore('access');
		const { code } = await consented(env, { details: [] });
		expect(await env.oauth.exchange(tokenRequest(code))).toHaveProperty(
			'access_token',
		);
	});
});
