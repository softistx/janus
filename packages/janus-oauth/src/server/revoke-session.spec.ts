/** `server.revokeSession`: what it ends, what it keeps, and what it needs of the store. */

import { describe, expect, it } from 'bun:test';
import { refreshOf, refused } from '../../test/flow';
import {
	active,
	consent,
	ENDED,
	exchange,
	refresh,
	twoSessions,
	undoSetup,
} from './revoke-session.fixtures';

describe('server.revokeSession', () => {
	it('ends the tokens and codes of one session and keeps the others', async () => {
		const { env, other, ended } = await twoSessions();
		const { code } = await consent(env, 'read', { sid: ENDED });
		expect(await env.oauth.revokeSession(ENDED)).toEqual({
			accessTokens: 1,
			refreshTokens: 1,
			codes: 1,
			deviceAuthorizations: 0,
		});
		expect(await active(env, ended.access_token)).toBe(false);
		expect(await active(env, other.access_token)).toBe(true);
		await refused(refresh(env, refreshOf(ended)));
		await refused(exchange(env, code));
		await refresh(env, refreshOf(other));
	});

	it('keeps the tombstone for 24 hours', async () => {
		const env = await undoSetup();
		await env.oauth.revokeSession(ENDED);
		env.clock.advance(24 * 3_600_000 - 1);
		expect(await env.store.isSessionRevoked?.(ENDED, env.clock.now())).toBe(
			true,
		);
		env.clock.advance(1);
		expect(await env.store.isSessionRevoked?.(ENDED, env.clock.now())).toBe(
			false,
		);
	});

	it('tells of it once, with the session and the counts', async () => {
		const env = await undoSetup();
		await env.oauth.revokeSession(ENDED);
		expect(env.seen).toMatchObject([
			{
				type: 'oauth.session.revoked',
				data: {
					sid: ENDED,
					accessTokens: 0,
					refreshTokens: 0,
					codes: 0,
					deviceAuthorizations: 0,
				},
			},
		]);
	});

	it('refuses an empty or missing sid with a TypeError', async () => {
		const env = await undoSetup();
		for (const sid of ['', undefined, 7]) {
			const error = await refused(env.oauth.revokeSession(sid as string));
			expect(error).toBeInstanceOf(TypeError);
			expect((error as Error).message).toBe(
				'revokeSession: sid must be a non-empty string',
			);
		}
	});

	it('leaves a store without the capability as it was, and says so', async () => {
		const env = await undoSetup();
		Object.assign(env.store, {
			revokeSession: undefined,
			isSessionRevoked: undefined,
		});
		const { code } = await consent(env, 'read', { sid: ENDED });
		const tokens = await exchange(env, code);
		await refresh(env, refreshOf(tokens));
		const error = await refused(env.oauth.revokeSession(ENDED));
		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toBe(
			'the store has no revokeSession() method',
		);
	});
});
