import { describe, expect, it } from 'bun:test';
import { deviceParams, deviceSetup } from '../../test/device';
import {
	ada,
	clientId,
	codeOf,
	confidentialId,
	issuer,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import type { OAuthEvent } from './events';
import { policyOption, withExchanger } from './token-exchange/grant.fixtures';

function collect() {
	const seen: OAuthEvent[] = [];
	return { seen, events: (e: OAuthEvent) => void seen.push(e) };
}
const types = (seen: readonly OAuthEvent[]) => seen.map((e) => e.type);

async function consented(env: ReturnType<typeof setup>) {
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const approved = await env.oauth.approve(user, requestId);
	return { user, approved };
}

describe('OAuth events', () => {
	it('approve emits oauth.grant.created with ids and no secret', async () => {
		const { seen, events } = collect();
		const env = setup({ events });
		const { user, approved } = await consented(env);
		expect(seen).toHaveLength(1);
		expect(seen[0]).toMatchObject({
			type: 'oauth.grant.created',
			issuer,
			clientId,
			userId: user.id,
			data: { grantId: approved.grantId, resource, via: 'authorization_code' },
		});
		expect(seen[0]?.id).toBeString();
		expect(seen[0]?.occurredAt).toBeInstanceOf(Date);
		expect(JSON.stringify(seen[0])).not.toContain(codeOf(approved.redirectTo));
	});

	it('deny emits oauth.request.denied', async () => {
		const { seen, events } = collect();
		const env = setup({ events });
		await env.ready;
		const { requestId } = await env.oauth.authorize(query());
		await env.oauth.deny(requestId);
		expect(seen).toMatchObject([
			{ type: 'oauth.request.denied', clientId, data: { resource } },
		]);
	});

	it('a reused refresh token emits oauth.refresh.reused', async () => {
		const { seen, events } = collect();
		const env = setup({ events });
		const { approved } = await consented(env);
		const first = await env.oauth.exchangeCode(
			tokenRequest(codeOf(approved.redirectTo)),
		);
		const refresh = (first as { refresh_token: string }).refresh_token;
		const request = {
			grant_type: 'refresh_token',
			refresh_token: refresh,
			client_id: clientId,
		};
		await env.oauth.exchangeRefreshToken(request);
		await refused(env.oauth.exchangeRefreshToken(request));
		const reused = seen.filter((e) => e.type === 'oauth.refresh.reused');
		expect(reused).toMatchObject([
			{ clientId, data: { grantId: approved.grantId } },
		]);
		expect(JSON.stringify(reused)).not.toContain(refresh);
	});

	it('a wrong client secret emits oauth.client.loginFailed', async () => {
		const { seen, events } = collect();
		const env = setup({ events });
		await env.ready;
		await refused(
			env.oauth.authenticateClient(
				{},
				{ clientId: confidentialId, clientSecret: 'nope' },
			),
		);
		await refused(
			env.oauth.authenticateClient(
				{},
				{ clientId: 'ghost', clientSecret: 'nope' },
			),
		);
		await refused(
			env.oauth.authenticateClient({ client_id: confidentialId }, null),
		);
		expect(seen.map((e) => [e.type, e.clientId, e.data['reason']])).toEqual([
			['oauth.client.loginFailed', confidentialId, 'wrong_secret'],
			['oauth.client.loginFailed', 'ghost', 'unknown_client'],
			['oauth.client.loginFailed', confidentialId, 'secret_missing'],
		]);
	});

	it('grants.revoke and revokeAll emit oauth.grant.revoked', async () => {
		const { seen, events } = collect();
		const env = setup({ events });
		const { user, approved } = await consented(env);
		await env.oauth.grants.revoke(user, approved.grantId);
		await env.oauth.grants.revokeAll(user);
		const revoked = seen.filter((e) => e.type === 'oauth.grant.revoked');
		expect(revoked).toMatchObject([
			{ userId: user.id, data: { grantId: approved.grantId, reason: 'user' } },
		]);
	});

	it('revokeAll, revokeAllBound, revokeForClient and the revoke endpoint emit grant.revoked', async () => {
		const { seen, events } = collect();
		const env = setup({ events });
		const { user, approved } = await consented(env);
		const first = await env.oauth.exchangeCode(
			tokenRequest(codeOf(approved.redirectTo)),
		);
		const refresh = (first as { refresh_token: string }).refresh_token;
		await env.oauth.revoke({ token: refresh, client_id: clientId });
		const after = seen.filter((e) => e.type === 'oauth.grant.revoked');
		expect(after).toMatchObject([
			{ clientId, userId: user.id, data: { reason: 'token' } },
		]);
		expect(JSON.stringify(seen)).not.toContain(refresh);
		const { requestId } = await env.oauth.authorize(query());
		await env.oauth.approve(user, requestId);
		expect(await env.oauth.grants.revokeAll(user)).toBe(1);
		const { requestId: again } = await env.oauth.authorize(query());
		await env.oauth.approve(user, again);
		expect(await env.oauth.grants.revokeForClient(clientId)).toBeGreaterThan(0);
		const reasons = seen
			.filter((e) => e.type === 'oauth.grant.revoked')
			.map((e) => [e.data['reason'], e.data['count']]);
		expect(reasons.slice(1)).toEqual([
			['user.all', 1],
			['client', expect.any(Number)],
		]);
	});

	it('the device grant emits grant.created and device.decided', async () => {
		const { seen, events } = collect();
		const env = await deviceSetup({ events });
		const asked = await env.oauth.authorizeDevice(deviceParams());
		await env.oauth.approveDevice(env.user, asked.user_code);
		const other = await env.oauth.authorizeDevice(deviceParams());
		await env.oauth.denyDevice(other.user_code);
		expect(types(seen)).toEqual([
			'oauth.grant.created',
			'oauth.device.decided',
			'oauth.device.decided',
		]);
		expect(seen.map((e) => e.data['decision'])).toEqual([
			undefined,
			'approved',
			'denied',
		]);
		expect(seen[0]?.data['via']).toBe('device');
	});

	it('a token exchange emits oauth.token.exchanged', async () => {
		const { seen, events } = collect();
		const env = await withExchanger(
			setup({ events, tokenExchange: policyOption() }),
		);
		const { token } = await env.issue();
		await env.exchange(token);
		const done = seen.filter((e) => e.type === 'oauth.token.exchanged');
		expect(done).toHaveLength(1);
		expect(done[0]?.data['mode']).toBe('delegation');
		expect(JSON.stringify(done)).not.toContain(token);
	});

	it('createClient and dynamic registration emit oauth.client.registered', async () => {
		const { seen, events } = collect();
		const env = setup({ events, registration: { dynamic: 'open' } });
		const made = await env.oauth.createClient({
			name: 'Made',
			redirectUris: ['https://app.example/cb'],
		});
		const dynamic = await env.oauth.registerClient({
			client_name: 'Dyn',
			redirect_uris: ['https://anywhere.example/cb'],
		});
		expect(seen.map((e) => [e.type, e.clientId, e.data['via']])).toEqual([
			['oauth.client.registered', made.client.id, 'createClient'],
			['oauth.client.registered', dynamic.client_id, 'dynamic'],
		]);
		expect(JSON.stringify(seen)).not.toContain(made.clientSecret ?? 'none!');
	});

	it('takes a list, async or sync, and a throwing listener fails nothing', async () => {
		const first = collect();
		const second: OAuthEvent[] = [];
		const warnings: string[] = [];
		const onWarning = (w: Error & { code?: string }) =>
			warnings.push(w.code ?? '');
		process.on('warning', onWarning);
		const env = setup({
			events: [
				() => {
					throw new Error('boom');
				},
				async () => {
					throw new Error('async boom');
				},
				first.events,
				async (e) => {
					await Promise.resolve();
					second.push(e);
				},
			],
		});
		const { approved } = await consented(env);
		await new Promise((r) => setTimeout(r, 5));
		process.off('warning', onWarning);
		expect(approved.grantId).toBeString();
		expect(first.seen).toHaveLength(1);
		expect(second).toHaveLength(1);
		expect(warnings.filter((c) => c === 'OAUTH_EVENT_FAILED')).toHaveLength(2);
	});

	it('refuses a listener that is not a function', () => {
		expect(() => setup({ events: 'no' as never })).toThrow(TypeError);
		expect(() => setup({ events: [() => {}, 1 as never] })).toThrow(TypeError);
	});

	it('emits nothing and costs nothing without events', async () => {
		const env = setup();
		const { approved } = await consented(env);
		expect(approved.grantId).toBeString();
	});
});
