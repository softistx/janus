/** The `revokeSession` specs' shared setup: two sessions of one user over one grant. Specs only. */

import { deviceParams, pollParams } from '../../test/device';
import {
	active,
	consent,
	deviceUndoSetup,
	exchange,
	type UndoEnv,
	undoSetup,
} from './undo-approval.fixtures';

export { active, consent, deviceUndoSetup, exchange, undoSetup };

export const ENDED = 'session-ended';
export const OTHER = 'session-other';

/** The tokens one session holds: one consent of `sid`, its code exchanged. */
export async function signedIn(env: UndoEnv, sid: string, scope = 'read') {
	const { code } = await consent(env, scope, { sid });
	return exchange(env, code);
}

const refreshOf = (token: string) => ({
	// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
	grant_type: 'refresh_token',
	// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
	refresh_token: token,
	// biome-ignore lint/style/useNamingConvention: the OAuth parameter name
	client_id: 'client-1',
});

export const refresh = (env: Pick<UndoEnv, 'oauth'>, token: string) =>
	env.oauth.exchangeRefreshToken(refreshOf(token));

/** Both sessions signed in: the ended one and the one that must keep working. */
export async function twoSessions() {
	const env = await undoSetup();
	const other = await signedIn(env, OTHER);
	const ended = await signedIn(env, ENDED);
	return { env, other, ended };
}

/** Runs `hook` once, before the next call of `method`. */
export function before(
	env: Pick<UndoEnv, 'store'>,
	method: keyof UndoEnv['store'],
	hook: () => unknown,
): void {
	const real = env.store[method] as (...args: never[]) => Promise<never>;
	Object.assign(env.store, {
		[method]: async (...args: never[]) => {
			Object.assign(env.store, { [method]: real });
			await hook();
			return real(...args);
		},
	});
}

/**
 * A tombstone that stands while its sweep has not reached what a request just
 * wrote: from now on the store answers that `sid` is revoked, and nothing is
 * swept until the server asks for it again.
 */
export function buried(env: Pick<UndoEnv, 'store'>, sid: string): void {
	const real = env.store.isSessionRevoked;
	if (real === undefined) throw new Error('the store has no isSessionRevoked');
	env.store.isSessionRevoked = async (asked, now) =>
		asked === sid || real.call(env.store, asked, now);
}

/** Every access token handed to the store for `sid`, and whether it still works. */
export function inserted(env: Pick<UndoEnv, 'store'>) {
	const hashes: string[] = [];
	const insert = env.store.insertAccessToken;
	env.store.insertAccessToken = async (record) => {
		hashes.push(record.tokenHash);
		return insert.call(env.store, record);
	};
	return async () => {
		const found = await Promise.all(
			hashes.map((hash) => env.store.findAccessToken(hash)),
		);
		return {
			written: hashes.length,
			live: found.filter((t) => t !== null && t.revokedAt === null).length,
		};
	};
}

export async function startDevice(
	env: Awaited<ReturnType<typeof deviceUndoSetup>>,
) {
	const started = await env.oauth.authorizeDevice(
		deviceParams({ scope: 'read' }),
	);
	const poll = () => {
		env.clock.advance(6_000);
		return env.oauth.exchangeDeviceCode(pollParams(started.device_code));
	};
	return { userCode: started.user_code, poll };
}
