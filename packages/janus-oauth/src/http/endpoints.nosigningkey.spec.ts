import { describe, expect, it } from 'bun:test';
import {
	ada,
	clientId,
	codeOf,
	query,
	refreshOf,
	resource,
} from '../../test/flow';
import { createMemorySigningKeys } from '../keys/memory';
import { rotateSigningKeys } from '../keys/rotate';
import { NoSigningKeyError, OAuthError } from '../server/errors';
import { codeBody, form, wire } from './endpoints.fixtures';

async function approvedCodeOf(env: ReturnType<typeof wire>) {
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo } = await env.oauth.approve(user, requestId);
	return codeOf(redirectTo);
}

describe('token endpoint without a current signing key', () => {
	it('answers 503 temporarily_unavailable and reports a NoSigningKeyError', async () => {
		const keys = createMemorySigningKeys();
		const env = wire({ accessTokens: { format: 'jwt', keys } });
		const code = await approvedCodeOf(env);

		const response = await env.endpoints.token(form(codeBody(code)));
		expect(response.status).toBe(503);
		expect(await response.json()).toMatchObject({
			error: 'temporarily_unavailable',
		});
		expect(env.errors).toEqual([
			expect.stringContaining('temporarily_unavailable: '),
		]);
	});

	it('does not spend the code: the same request succeeds once a key exists', async () => {
		const keys = createMemorySigningKeys();
		const env = wire({ accessTokens: { format: 'jwt', keys } });
		const code = await approvedCodeOf(env);
		expect((await env.endpoints.token(form(codeBody(code)))).status).toBe(503);

		await rotateSigningKeys(keys, {
			now: env.clock.now(),
			lead: '1h',
			retireAfter: '2h',
		});
		const retry = await env.endpoints.token(form(codeBody(code)));
		expect(retry.status).toBe(200);
	});

	it('throws a typed OAuthError from the programmatic exchange', async () => {
		const keys = createMemorySigningKeys();
		const env = wire({ accessTokens: { format: 'jwt', keys } });
		const code = await approvedCodeOf(env);
		const error = await env.oauth.exchange(codeBody(code)).catch((e) => e);
		expect(error).toBeInstanceOf(NoSigningKeyError);
		expect(error).toBeInstanceOf(OAuthError);
		expect(error).toMatchObject({
			code: 'temporarily_unavailable',
			status: 503,
		});
	});

	it('does not burn the refresh token: it rotates once a key exists again', async () => {
		const keys = createMemorySigningKeys();
		const env = wire({ accessTokens: { format: 'jwt', keys } });
		const now = env.clock.now();
		await rotateSigningKeys(keys, { now, lead: '1h', retireAfter: '2h' });
		const code = await approvedCodeOf(env);
		const first = await env.oauth.exchange(codeBody(code));
		// Retire every key: the store has no current key any more.
		const current = await keys.findCurrentKey(now);
		if (current === null) throw new Error('no key to retire');
		await keys.retire(current.kid, now, new Date(now.getTime() + 3_600_000));
		const later = now;
		const refresh = (token: string) =>
			env.endpoints.token(
				form({
					grant_type: 'refresh_token',
					refresh_token: token,
					client_id: clientId,
					resource,
				}),
			);
		if (await keys.findCurrentKey(later)) throw new Error('key still current');
		expect((await refresh(refreshOf(first))).status).toBe(503);

		await rotateSigningKeys(keys, {
			now: later,
			lead: '1h',
			retireAfter: '2h',
		});
		expect((await refresh(refreshOf(first))).status).toBe(200);
	});
});
