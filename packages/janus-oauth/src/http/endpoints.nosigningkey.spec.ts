import { describe, expect, it } from 'bun:test';
import { ada, codeOf, query } from '../../test/flow';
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
});
