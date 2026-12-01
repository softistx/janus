import { describe, expect, test } from 'bun:test';
import { ready, uri } from '../../test/backchannel';
import { clientId } from '../../test/flow';

describe('backchannelLogout: a stored URI that registration never saw', () => {
	test('is never POSTed to when it is not https:', async () => {
		const env = await ready([200], {
			backchannelLogoutUri: 'http://client.example.test/logout',
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({ outcome: 'failed', attempts: 0 });
		expect(env.sent).toHaveLength(0);
	});
});

describe('backchannelLogout: which clients', () => {
	test('skips a client with no URI, an unknown one, and one that needs a sid', async () => {
		const env = await ready([200], {
			backchannelLogoutUri: uri,
			backchannelLogoutSessionRequired: true,
		});
		await env.store.upsertClient({
			id: 'plain',
			name: 'Plain',
			redirectUris: ['https://plain.example.test/cb'],
			source: 'registered',
			createdAt: new Date(),
			expiresAt: null,
		});
		const results = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId, 'plain', 'ghost', 'plain'],
		});
		expect(results).toEqual([
			{ clientId, outcome: 'skipped', reason: 'sidRequired', attempts: 0 },
			{ clientId: 'plain', outcome: 'skipped', reason: 'noUri', attempts: 0 },
			{
				clientId: 'ghost',
				outcome: 'skipped',
				reason: 'unknownClient',
				attempts: 0,
			},
		]);
		expect(env.sent).toHaveLength(0);
	});

	test('sends a client that needs a sid one when the application has it', async () => {
		const env = await ready([200], {
			backchannelLogoutUri: uri,
			backchannelLogoutSessionRequired: true,
		});
		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			sid: 'sid-9',
			clientIds: [clientId],
		});
		expect(result?.outcome).toBe('delivered');
	});

	test('a failing client does not stop the others', async () => {
		const sent: string[] = [];
		const env = await ready([200], undefined, {
			retries: 0,
			fetch: async (url) => {
				sent.push(url);
				return new Response(null, { status: url === uri ? 500 : 204 });
			},
		});
		await env.store.upsertClient({
			id: 'second',
			name: 'Second',
			redirectUris: ['https://second.example.test/cb'],
			source: 'registered',
			createdAt: new Date(),
			expiresAt: null,
			backchannelLogoutUri: 'https://second.example.test/bc',
		});
		const results = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			clientIds: [clientId, 'second'],
		});
		expect(results.map((r) => [r.clientId, r.outcome])).toEqual([
			[clientId, 'failed'],
			['second', 'delivered'],
		]);
		expect(sent).toHaveLength(2);
	});
});
