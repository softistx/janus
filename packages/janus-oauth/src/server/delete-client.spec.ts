import { describe, expect, it } from 'bun:test';
import { bearer, clientId, refused, resource, setup } from '../../test/flow';
import type { OAuthAccessTokenRecord } from '../store/types';
import { deleteClient } from './delete-client';
import { opened, refreshRequest } from './refresh.fixtures';
import { exchangerId, withExchanger } from './token-exchange/grant.fixtures';

const delegation = () => ({
	policy: () => ({ mode: 'delegation' as const }),
});

describe('OAuthServer.deleteClient', () => {
	it('deletes the record, and the code-grant and refresh tokens stop working', async () => {
		const env = await opened();
		const caller = bearer(env.first.access_token);
		expect(await env.oauth.authenticate(caller, { resource })).not.toBeNull();
		expect(await env.oauth.deleteClient(clientId)).toBe(true);
		expect(await env.store.findClient(clientId)).toBeNull();
		expect(await env.oauth.authenticate(caller, { resource })).toBeNull();
		const error = await refused(
			env.oauth.exchangeRefreshToken(refreshRequest(env.first.refresh_token)),
		);
		// A public client: unknown without credentials, so the token check refuses
		// it. A confidential client with its credentials gets invalid_client.
		expect(error).toMatchObject({ code: 'invalid_grant' });
		expect((await env.store.findGrant(env.grantId))?.revokedAt).not.toBeNull();
	});

	it('closes an exchanged token held under the subject grant, and leaves the subject token alone', async () => {
		const env = await withExchanger(setup({ tokenExchange: delegation() }));
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		const exchanged = bearer(answer.access_token);
		expect(
			await env.oauth.authenticate(exchanged, { resource }),
		).not.toBeNull();
		expect(await env.oauth.deleteClient(exchangerId)).toBe(true);
		expect(await env.oauth.authenticate(exchanged, { resource })).toBeNull();
		expect(
			await env.oauth.authenticate(bearer(token), { resource }),
		).not.toBeNull();
	});

	it('answers false for an unknown client, and still sweeps what an earlier raw delete left', async () => {
		const env = await withExchanger(setup({ tokenExchange: delegation() }));
		const { token } = await env.issue();
		const exchanged = bearer((await env.exchange(token)).access_token);
		await env.store.deleteClient(exchangerId);
		expect(
			await env.oauth.authenticate(exchanged, { resource }),
		).not.toBeNull();
		expect(await env.oauth.deleteClient(exchangerId)).toBe(false);
		expect(await env.oauth.authenticate(exchanged, { resource })).toBeNull();
	});

	it('throws a TypeError on a store without revokeClientGrants, and the client stays', async () => {
		const env = setup();
		await env.ready;
		(env.store as { revokeClientGrants?: unknown }).revokeClientGrants =
			undefined;
		const error = await refused(env.oauth.deleteClient(clientId));
		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toBe(
			'the store has no revokeClientGrants() method',
		);
		expect(await env.store.findClient(clientId)).not.toBeNull();
	});

	it('is invalid_grant, and the stored token revoked, when the client is deleted mid-exchange', async () => {
		const inserted: OAuthAccessTokenRecord[] = [];
		const env = await withExchanger(
			setup({
				tokenExchange: {
					policy: async () => {
						await env.oauth.deleteClient(exchangerId);
						return { mode: 'delegation' as const };
					},
				},
			}),
		);
		const { token } = await env.issue();
		const original = env.store.insertAccessToken.bind(env.store);
		env.store.insertAccessToken = (record) => {
			inserted.push(record);
			return original(record);
		};
		const error = await refused(env.exchange(token));
		expect(error).toMatchObject({ code: 'invalid_grant' });
		expect(inserted).toHaveLength(1);
		const stored = await env.store.findAccessToken(
			(inserted[0] as OAuthAccessTokenRecord).tokenHash,
		);
		expect(stored?.revokedAt).not.toBeNull();
	});
});

describe('deleteClient (standalone)', () => {
	it('is exported from the package root', async () => {
		const root = await import('../index');
		expect(root.deleteClient).toBe(deleteClient);
	});

	it('deletes the record and closes the tokens with only a store', async () => {
		const env = await opened();
		const caller = bearer(env.first.access_token);
		expect(await env.oauth.authenticate(caller, { resource })).not.toBeNull();
		expect(await deleteClient(env.store, clientId, { now: new Date() })).toBe(
			true,
		);
		expect(await env.store.findClient(clientId)).toBeNull();
		expect(await env.oauth.authenticate(caller, { resource })).toBeNull();
		expect((await env.store.findGrant(env.grantId))?.revokedAt).not.toBeNull();
	});

	it('throws a TypeError before deleting on a store without revokeClientGrants', async () => {
		const env = setup();
		await env.ready;
		(env.store as { revokeClientGrants?: unknown }).revokeClientGrants =
			undefined;
		const error = await refused(deleteClient(env.store, clientId));
		expect(error).toBeInstanceOf(TypeError);
		expect(await env.store.findClient(clientId)).not.toBeNull();
	});
});
