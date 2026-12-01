import { describe, expect, test } from 'bun:test';
import { ready } from '../../test/backchannel';
import { clientId } from '../../test/flow';

describe('backchannelLogout: delivery', () => {
	test('retries a 5xx and a network error, then succeeds', async () => {
		const env = await ready([503, new Error('connection reset'), 200]);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toEqual({
			clientId,
			outcome: 'delivered',
			attempts: 3,
			status: 200,
		});
	});

	test('gives up after the retries and reports the last status', async () => {
		const env = await ready([500]);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(env.sent).toHaveLength(3);
		expect(result).toMatchObject({
			outcome: 'failed',
			attempts: 3,
			status: 500,
			error: 'status 500',
		});
	});

	test('does not retry a 4xx: the client refused the token', async () => {
		const env = await ready([400]);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(env.sent).toHaveLength(1);
		expect(result).toMatchObject({
			outcome: 'failed',
			attempts: 1,
			status: 400,
		});
	});

	test('retries a 429, and a redirect answer is not a success', async () => {
		const env = await ready([429, 302], undefined, { retries: 1 });
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({
			outcome: 'failed',
			attempts: 2,
			status: 302,
		});
	});

	test('reports a failure of the transport and never throws', async () => {
		const env = await ready([new Error('connection refused')], undefined, {
			retries: 0,
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toEqual({
			clientId,
			outcome: 'failed',
			attempts: 1,
			error: 'network',
		});
	});

	test('times out an attempt that never answers', async () => {
		const env = await ready([200], undefined, {
			retries: 0,
			timeout: 20,
			fetch: (_url, init) =>
				new Promise((_resolve, reject) => {
					init.signal?.addEventListener('abort', () =>
						reject(init.signal?.reason),
					);
				}),
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({
			outcome: 'failed',
			error: 'timeout',
		});
	});
});
