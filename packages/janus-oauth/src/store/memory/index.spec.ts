import { describe, expect, it } from 'bun:test';
import {
	accessOf,
	at,
	clientOf,
	deviceOf,
	grantOf,
} from '../../conformance/fixtures';
import { hashOAuthSecret, mintOAuthSecret } from '../../secrets';
import { assertOAuthStore } from '../methods';
import { createMemoryOAuthStore } from './index';

describe('the memory store', () => {
	it('is an OAuthStore', () => {
		expect(() => assertOAuthStore(createMemoryOAuthStore())).not.toThrow();
	});

	it('has the sessionRevocation capability, which a store takes whole or not at all', () => {
		const store = createMemoryOAuthStore();
		expect(typeof store.revokeSession).toBe('function');
		expect(typeof store.isSessionRevoked).toBe('function');
		for (const method of ['revokeSession', 'isSessionRevoked'] as const) {
			const { [method]: _, ...half } = store;
			expect(() => assertOAuthStore(half)).toThrow(
				`the store has no ${method}() method; the sessionRevocation capability takes all of revokeSession, isSessionRevoked or none`,
			);
		}
		const {
			revokeSession: _a,
			isSessionRevoked: _b,
			...without
		} = createMemoryOAuthStore();
		expect(() => assertOAuthStore(without)).not.toThrow();
	});

	it('forgets a lapsed tombstone in deleteExpiredOAuthRecords, and keeps a standing one', async () => {
		const store = createMemoryOAuthStore();
		await store.revokeSession?.('ses_old', { at: at(0), until: at(10) });
		await store.revokeSession?.('ses_new', { at: at(0), until: at(30) });
		expect(await store.deleteExpiredOAuthRecords?.(at(10))).toBe(1);
		expect(await store.isSessionRevoked?.('ses_old', at(0))).toBe(false);
		expect(await store.isSessionRevoked?.('ses_new', at(20))).toBe(true);
	});

	it('refuses a plain token: a store holds hashes, never a secret', async () => {
		const store = createMemoryOAuthStore();
		const token = { ...accessOf(grantOf(), 'a'), tokenHash: mintOAuthSecret() };
		await expect(store.insertAccessToken(token)).rejects.toThrow(TypeError);
		await expect(
			store.insertAccessToken({ ...token, tokenHash: hashOAuthSecret('x') }),
		).resolves.toBeUndefined();
	});

	it('counts its clients, all of them or those of one source, without paging', async () => {
		const store = createMemoryOAuthStore();
		expect(await store.countClients?.()).toBe(0);
		for (const id of ['a', 'b', 'c'])
			await store.upsertClient(clientOf({ id }));
		await store.upsertClient(
			clientOf({
				id: 'https://client.example.test/metadata.json',
				source: 'metadata',
				expiresAt: new Date(1_000),
			}),
		);
		expect(await store.countClients?.()).toBe(4);
		expect(await store.countClients?.({})).toBe(4);
		expect(await store.countClients?.({ source: 'registered' })).toBe(3);
		expect(await store.countClients?.({ source: 'metadata' })).toBe(1);
		await store.deleteClient('a');
		expect(await store.countClients?.({ source: 'registered' })).toBe(2);
	});

	it('copies records in and out', async () => {
		const store = createMemoryOAuthStore();
		const grant = grantOf();
		await store.upsertGrant(grant);
		const found = await store.findGrant(grant.id);
		expect(found).not.toBeNull();
		(found?.scopes as string[] | undefined)?.push('admin');
		expect((await store.findGrant(grant.id))?.scopes).toEqual(grant.scopes);
	});

	it('sweeps what lapsed, grants excepted', async () => {
		const store = createMemoryOAuthStore();
		const grant = grantOf();
		await store.upsertGrant(grant);
		const token = accessOf(grant, 'a', { expiresAt: new Date(1_000) });
		await store.insertAccessToken(token);
		expect(await store.deleteExpiredOAuthRecords?.(new Date(1_000))).toBe(1);
		expect(await store.findAccessToken(token.tokenHash)).toBeNull();
		expect(await store.findGrant(grant.id)).not.toBeNull();
	});
});

describe('the memory store, device authorizations', () => {
	it('refuses a plain code: a store holds hashes, never a secret', async () => {
		const store = createMemoryOAuthStore();
		await expect(
			store.insertDeviceAuthorization?.(
				deviceOf({ userCodeHash: 'BCDF-GHJK' }),
			),
		).rejects.toThrow(TypeError);
	});

	it('copies records in and out', async () => {
		const store = createMemoryOAuthStore();
		const record = deviceOf();
		await store.insertDeviceAuthorization?.(record);
		const found = await store.findDeviceAuthorization?.(record.userCodeHash);
		(found?.scopes as string[] | undefined)?.push('admin');
		expect(
			(await store.findDeviceAuthorization?.(record.userCodeHash))?.scopes,
		).toEqual(record.scopes);
	});

	it('sweeps a lapsed authorization', async () => {
		const store = createMemoryOAuthStore();
		const record = deviceOf({ expiresAt: new Date(1_000) });
		await store.insertDeviceAuthorization?.(record);
		expect(await store.deleteExpiredOAuthRecords?.(new Date(1_000))).toBe(1);
		expect(
			await store.findDeviceAuthorization?.(record.userCodeHash),
		).toBeNull();
	});
});

describe('assertOAuthStore', () => {
	it('names the first method a store lacks', () => {
		const { findClient: _, ...rest } = createMemoryOAuthStore();
		expect(() => assertOAuthStore(rest)).toThrow('findClient');
		expect(() => assertOAuthStore(null)).toThrow(TypeError);
	});

	it('takes the device capability whole or not at all', () => {
		const { pollDeviceAuthorization: _, ...partial } = createMemoryOAuthStore();
		expect(() => assertOAuthStore(partial)).toThrow(TypeError);
		expect(() => assertOAuthStore(partial)).toThrow('pollDeviceAuthorization');
		const {
			insertDeviceAuthorization: _a,
			findDeviceAuthorization: _b,
			decideDeviceAuthorization: _c,
			pollDeviceAuthorization: _d,
			...without
		} = createMemoryOAuthStore();
		expect(() => assertOAuthStore(without)).not.toThrow();
	});
});

describe('secrets', () => {
	it('hashes to sha256 hex and mints distinct secrets', () => {
		expect(hashOAuthSecret('abc')).toBe(
			'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
		);
		expect(mintOAuthSecret()).not.toBe(mintOAuthSecret());
	});
});
