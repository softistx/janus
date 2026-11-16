import { describe, expect, it } from 'bun:test';
import {
	ada,
	clientId,
	codeOf,
	query,
	refreshOf,
	setup,
	tokenRequest,
} from '../../test/flow';
import type { OAuthClientGrantType } from '../store/types';

/** A code exchange for a client whose `grantTypes` is `grants`; counts the refresh rows the store is given. */
async function exchangeFor(
	grants: readonly OAuthClientGrantType[] | undefined,
	overrides: Parameters<typeof setup>[0] = {},
) {
	const env = setup(overrides);
	await env.ready;
	const user = await env.auth.create(ada);
	const client = await env.store.findClient(clientId);
	if (client === null) throw new Error('the fixture client is missing');
	await env.store.upsertClient({
		...client,
		...(grants === undefined ? {} : { grantTypes: grants }),
	});
	const inserted: unknown[] = [];
	const insert = env.store.insertRefreshToken.bind(env.store);
	env.store.insertRefreshToken = (record) => {
		inserted.push(record);
		return insert(record);
	};
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo } = await env.oauth.approve(user, requestId);
	const answer = await env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo)));
	return { ...env, answer, inserted };
}

describe('exchangeCode: a refresh token only for a client with the refresh grant', () => {
	it('a client that lists authorization_code alone gets no refresh_token key and no refresh row', async () => {
		const { answer, inserted } = await exchangeFor(['authorization_code']);
		expect('refresh_token' in answer).toBe(false);
		expect(answer.access_token).toBeString();
		expect(inserted).toHaveLength(0);
	});

	it('a client with no list gets one', async () => {
		const { answer, inserted } = await exchangeFor(undefined);
		expect(refreshOf(answer)).toBeString();
		expect(inserted).toHaveLength(1);
	});

	it('a client that lists both grants gets one', async () => {
		const { answer, inserted } = await exchangeFor([
			'authorization_code',
			'refresh_token',
		]);
		expect(refreshOf(answer)).toBeString();
		expect(inserted).toHaveLength(1);
	});

	it('the tokenResponse hook receives refreshToken null, never undefined', async () => {
		const seen: unknown[] = [];
		await exchangeFor(['authorization_code'], {
			tokenResponse: (context) => {
				seen.push(context.tokens.refreshToken);
				return {};
			},
		});
		expect(seen).toEqual([null]);
	});
});
