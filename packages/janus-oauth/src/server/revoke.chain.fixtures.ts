/** Specs only: one user who signs in to the same client more than once, all under one grant. */

import {
	ada,
	bearer,
	clientId,
	codeOf,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
	withRefresh,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import type { OAuthStore } from '../store/types';
import type { OAuthEvent } from './events';

export async function chainOpened(options: Parameters<typeof setup>[0] = {}) {
	const seen: OAuthEvent[] = [];
	const env = setup({ events: (event) => void seen.push(event), ...options });
	await env.ready;
	const user = await env.auth.create(ada);
	let grantId = '';
	/** A consent over the one grant; the clock moves first, so that two differ. */
	const approve = async () => {
		env.clock.advance(1_000);
		const { requestId } = await env.oauth.authorize(query());
		const approved = await env.oauth.approve(user, requestId);
		grantId = approved.grantId;
		return codeOf(approved.redirectTo);
	};
	const exchangeCode = async (code: string) => {
		env.clock.advance(1_000);
		return withRefresh(await env.oauth.exchangeCode(tokenRequest(code)));
	};
	/** One sign-in: a chain of its own. */
	const signIn = async () => exchangeCode(await approve());
	const refreshRequest = (refreshToken: string) => ({
		// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
		grant_type: 'refresh_token',
		// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
		refresh_token: refreshToken,
		// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
		client_id: clientId,
	});
	const refresh = async (token: string) => {
		env.clock.advance(1_000);
		return withRefresh(await env.oauth.exchange(refreshRequest(token)));
	};
	/** The refusal of a refresh. */
	const refusedRefresh = (token: string) =>
		refused(env.oauth.exchange(refreshRequest(token)));
	const revoke = (token: string) =>
		// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
		env.oauth.revoke({ token, client_id: clientId });
	/** Whether the access token still opens the resource. */
	const works = async (accessToken: string) =>
		(await env.oauth.authenticate(bearer(accessToken), { resource })) !== null;
	const standing = async () =>
		(await env.store.findGrant(grantId))?.revokedAt === null;
	const refreshRecord = (token: string) =>
		env.store.findRefreshToken(hashOAuthSecret(token));
	const accessRecord = (token: string) =>
		env.store.findAccessToken(hashOAuthSecret(token));
	const types = () => seen.map((event) => event.type);
	return {
		...env,
		user,
		seen,
		types,
		approve,
		exchangeCode,
		signIn,
		refresh,
		refusedRefresh,
		revoke,
		works,
		standing,
		refreshRecord,
		accessRecord,
	};
}

/** Runs `run` with the store writing tokens as records older than chains: no `chainId`. */
export async function asOlderRecords<T>(
	store: OAuthStore,
	run: () => Promise<T>,
): Promise<T> {
	const { insertAccessToken, insertRefreshToken } = store;
	const writable = store as {
		insertAccessToken: typeof insertAccessToken;
		insertRefreshToken: typeof insertRefreshToken;
	};
	writable.insertAccessToken = (token) => {
		const { chainId: _, ...older } = token;
		return insertAccessToken.call(store, older);
	};
	writable.insertRefreshToken = (token) => {
		const { chainId: _, ...older } = token;
		return insertRefreshToken.call(store, older);
	};
	try {
		return await run();
	} finally {
		writable.insertAccessToken = insertAccessToken;
		writable.insertRefreshToken = insertRefreshToken;
	}
}
