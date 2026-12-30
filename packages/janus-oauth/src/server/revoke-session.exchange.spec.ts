/** `revokeSession` over the tokens a token exchange made from a session's token. */

import { describe, expect, it } from 'bun:test';
import { refused, resource } from '../../test/flow';
import {
	active,
	before,
	ENDED,
	inserted,
	OTHER,
	signedIn,
	undoSetup,
} from './revoke-session.fixtures';
import { policyOption, withExchanger } from './token-exchange/grant.fixtures';
import type { OAuthTokenResponseContext } from './token-response';

async function exchanging() {
	const answered: OAuthTokenResponseContext[] = [];
	const env = await withExchanger(
		await undoSetup({
			tokenExchange: policyOption(),
			tokenResponse: (context) => void answered.push(context),
		}),
	);
	const other = await signedIn(env, OTHER);
	const mine = await signedIn(env, ENDED);
	return { env, other, mine, answered };
}

describe('a token exchanged from the token of a session', () => {
	it('dies with the session, and one of another session stays', async () => {
		const { env, other, mine, answered } = await exchanging();
		const gone = await env.exchange(mine.access_token);
		const kept = await env.exchange(other.access_token);

		// The `sid` is the record's: neither introspection nor the hook gains it.
		expect(
			await env.oauth.introspect({ token: gone.access_token }),
		).not.toHaveProperty('sid');
		const exchanges = answered.filter((a) => a.grantType.endsWith('exchange'));
		expect(exchanges).toHaveLength(2);
		for (const context of exchanges) {
			expect(context).not.toHaveProperty('sid');
		}

		expect(await env.oauth.revokeSession(ENDED)).toMatchObject({
			accessTokens: 2,
		});
		expect(await active(env, gone.access_token)).toBe(false);
		expect(await active(env, kept.access_token)).toBe(true);
	});

	it('is refused and left dead when the session ends before its insert', async () => {
		const { env, other, mine } = await exchanging();
		const tokens = inserted(env);
		before(env, 'insertAccessToken', () => env.oauth.revokeSession(ENDED));
		expect(await refused(env.exchange(mine.access_token))).toMatchObject({
			code: 'invalid_grant',
			message: 'the session was ended',
		});
		expect(await tokens()).toEqual({ written: 1, live: 0 });
		expect(
			(await env.store.findUserGrant(env.user.id, 'client-1', resource))
				?.revokedAt,
		).toBeNull();
		expect(env.seen.map((e) => e.type)).not.toContain('oauth.token.exchanged');
		expect(
			await active(env, (await env.exchange(other.access_token)).access_token),
		).toBe(true);
	});
});
