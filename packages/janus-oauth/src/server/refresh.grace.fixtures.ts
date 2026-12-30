/** Specs only: a server with `lifetimes.refreshReuseGrace`, and a refresh token already rotated once. */

import {
	bearer,
	refreshOf,
	resource,
	type setup,
	withRefresh,
} from '../../test/flow';
import type { OAuthEvent } from './events';
import type { OAuthLifetimes } from './options';
import { opened, refreshRequest } from './refresh.fixtures';

/** The grace the specs open, in milliseconds. */
export const GRACE = 5_000;

export async function graceOpened(
	lifetimes: OAuthLifetimes = {},
	options: Parameters<typeof setup>[0] = {},
) {
	const seen: OAuthEvent[] = [];
	const env = await opened({
		...options,
		lifetimes: { refreshReuseGrace: '5s', ...lifetimes },
		events: (event) => void seen.push(event),
	});
	const refresh = async (
		token: string,
		extra: Readonly<Record<string, string>> = {},
	) => withRefresh(await env.oauth.exchange(refreshRequest(token, extra)));
	/** Whether the access token still opens the resource. */
	const works = async (answer: Awaited<ReturnType<typeof refresh>>) =>
		(await env.oauth.authenticate(bearer(answer.access_token), {
			resource,
		})) !== null;
	const standing = async () =>
		(await env.store.findGrant(env.grantId))?.revokedAt === null;
	const reuses = () =>
		seen.filter((event) => event.type === 'oauth.refresh.reused');
	return { ...env, seen, refresh, works, standing, reuses };
}

/** `spent` rotated once into `winner`. */
export async function graceRotated(
	lifetimes: OAuthLifetimes = {},
	options: Parameters<typeof setup>[0] = {},
) {
	const env = await graceOpened(lifetimes, options);
	const spent = env.first.refresh_token;
	const winner = await env.refresh(spent);
	return { ...env, spent, winner, successor: refreshOf(winner) };
}

/** Counts the tokens stored from now on: a tolerated use inserts, a rotation does not. */
export function insertions(env: Awaited<ReturnType<typeof graceOpened>>) {
	const made: string[] = [];
	const access = env.store.insertAccessToken;
	env.store.insertAccessToken = async (record) => {
		made.push(record.tokenHash);
		return access.call(env.store, record);
	};
	const refresh = env.store.insertRefreshToken;
	env.store.insertRefreshToken = async (record) => {
		made.push(record.tokenHash);
		return refresh.call(env.store, record);
	};
	return made;
}
