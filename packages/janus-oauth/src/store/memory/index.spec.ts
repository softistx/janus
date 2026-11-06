import { describe, expect, it } from 'bun:test';
import { accessOf, grantOf } from '../../conformance/fixtures';
import { hashOAuthSecret, mintOAuthSecret } from '../../secrets';
import { assertOAuthStore } from '../methods';
import { createMemoryOAuthStore } from './index';

describe('the memory store', () => {
	it('is an OAuthStore', () => {
		expect(() => assertOAuthStore(createMemoryOAuthStore())).not.toThrow();
	});

	it('refuses a plain token: a store holds hashes, never a secret', async () => {
		const store = createMemoryOAuthStore();
		const token = { ...accessOf(grantOf(), 'a'), tokenHash: mintOAuthSecret() };
		await expect(store.insertAccessToken(token)).rejects.toThrow(TypeError);
		await expect(
			store.insertAccessToken({ ...token, tokenHash: hashOAuthSecret('x') }),
		).resolves.toBeUndefined();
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

describe('assertOAuthStore', () => {
	it('names the first method a store lacks', () => {
		const { findClient: _, ...rest } = createMemoryOAuthStore();
		expect(() => assertOAuthStore(rest)).toThrow('findClient');
		expect(() => assertOAuthStore(null)).toThrow(TypeError);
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
