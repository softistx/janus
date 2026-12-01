import { describe, expect, test } from 'bun:test';
import { ready } from '../../test/backchannel';
import { clientId, setup } from '../../test/flow';

describe('backchannelLogout: the default transport', () => {
	test('refuses a private or loopback address, and never connects', async () => {
		for (const bad of [
			'https://127.0.0.1/logout',
			'https://[::1]/logout',
			'https://169.254.169.254/latest',
			'https://localhost/logout',
		]) {
			const env = await setup({
				backchannelLogout: { retries: 2, retryDelay: 1 },
			});
			await env.store.upsertClient({
				id: clientId,
				name: 'Example client',
				redirectUris: ['https://client.example.test/callback'],
				source: 'registered',
				createdAt: new Date(),
				expiresAt: null,
				backchannelLogoutUri: bad,
			});
			const [result] = await env.oidc.backchannelLogout(env.oauth, {
				subject: env.user.id,
				clientIds: [clientId],
			});
			expect(result).toEqual({
				clientId,
				outcome: 'failed',
				attempts: 1,
				error: 'blocked',
			});
		}
	});
});

describe('backchannelLogout: results hold no raw message', () => {
	test('a store failure is `store`', async () => {
		const env = await ready([200]);
		const broken = {
			issuer: env.oauth.issuer,
			client: async () => {
				throw new Error('mongodb://user:secret@db');
			},
		};
		const [result] = await env.oidc.backchannelLogout(broken as never, {
			subject: env.user.id,
			clientIds: [clientId],
			keys: env.keys,
		});
		expect(result).toEqual({
			clientId,
			outcome: 'failed',
			attempts: 0,
			error: 'store',
		});
	});

	test('a transport error naming the URI is `network`', async () => {
		const env = await ready(
			[new Error(`connect ECONNREFUSED ${'https://client.example.test'}`)],
			undefined,
			{ retries: 0 },
		);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result?.error).toBe('network');
	});
});

describe('backchannelLogout: concurrency and the clock', () => {
	test('sends at most `concurrency` tokens at once, all of them in order', async () => {
		let running = 0;
		let peak = 0;
		const env = await ready([200], undefined, {
			concurrency: 3,
			fetch: async () => {
				running++;
				peak = Math.max(peak, running);
				await new Promise((resolve) => setTimeout(resolve, 5));
				running--;
				return new Response(null, { status: 200 });
			},
		});
		const ids = Array.from({ length: 10 }, (_, i) => `c${i}`);
		for (const id of ids) {
			await env.store.upsertClient({
				id,
				name: id,
				redirectUris: [`https://${id}.example.test/cb`],
				source: 'registered',
				createdAt: new Date(),
				expiresAt: null,
				backchannelLogoutUri: `https://${id}.example.test/bc`,
			});
		}
		const results = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: ids,
		});
		expect(results.map((r) => r.clientId)).toEqual(ids);
		expect(results.every((r) => r.outcome === 'delivered')).toBe(true);
		expect(peak).toBe(3);
	});

	test('stamps the tokens with the injected clock', async () => {
		const at = new Date('2030-01-01T00:00:00Z');
		const env = await ready([200], undefined, { now: () => at });
		await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		const payload = JSON.parse(
			Buffer.from(
				(env.sent[0]?.token ?? '').split('.')[1] ?? '',
				'base64url',
			).toString(),
		) as { iat: number };
		expect(payload.iat).toBe(at.getTime() / 1000);
	});
});

describe('backchannelLogout: what the guard refuses', () => {
	const refusal = (reason: string, name = 'ClientMetadataError') =>
		Object.assign(new Error('refused'), { name, reason });

	test.each(['blocked_address', 'host_not_allowed', 'port_not_allowed'])(
		'%s is final: one attempt, `blocked`',
		async (reason) => {
			const env = await ready([refusal(reason)], undefined, { retries: 2 });
			const [result] = await env.oidc.backchannelLogout(env.oauth, {
				subject: env.user.id,
				clientIds: [clientId],
			});
			expect(result).toEqual({
				clientId,
				outcome: 'failed',
				attempts: 1,
				error: 'blocked',
			});
			expect(env.sent).toHaveLength(1);
		},
	);

	test('a DNS failure is retried, then reported as `blocked`', async () => {
		const env = await ready([refusal('unresolvable')], undefined, {
			retries: 2,
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toEqual({
			clientId,
			outcome: 'failed',
			attempts: 3,
			error: 'blocked',
		});
	});

	test('a refusal from another copy of the class is told by its name', async () => {
		const env = await ready([refusal('blocked_address')], undefined, {
			retries: 2,
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({ error: 'blocked', attempts: 1 });
	});

	test('an error with another name stays a network error', async () => {
		const env = await ready(
			[refusal('blocked_address', 'SomethingElse')],
			undefined,
			{ retries: 1 },
		);
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({ error: 'network', attempts: 2 });
	});
});
