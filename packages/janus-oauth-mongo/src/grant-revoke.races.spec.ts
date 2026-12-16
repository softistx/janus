import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mintId } from '@softistx/janus';
import type { OAuthGrantRecord } from '@softistx/janus-oauth';
import type { Collection, Db, Document } from 'mongodb';
import { startMongo, type TestServer } from '../test/server';
import { createMongoOAuth, syncMongoOAuth } from './index';

/**
 * A revoked grant is final: no interleaving of an upsert with a revoke
 * brings a revoked grant id back to life. The delete and the update of an
 * upsert are two operations, so each race is driven at its exact seam: a
 * hook runs once, right after the upsert's delete step.
 */
const T0 = Date.UTC(2026, 0, 1);
const RESOURCE = 'https://api.example.test';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

function grantOf(
	id: string,
	userId: string,
	scopes = ['read'],
): OAuthGrantRecord {
	return {
		id,
		userId,
		clientId: 'client-1',
		resource: RESOURCE,
		scopes,
		createdAt: new Date(T0),
		updatedAt: new Date(T0),
		revokedAt: null,
	};
}

/** A `Db` whose grants collection runs `hook` once, `when` the first `method` call runs. */
function seamed(
	db: Db,
	method: 'findOneAndUpdate' | 'findOneAndDelete',
	when: 'before' | 'after',
	hook: () => Promise<void>,
): Db {
	let fired = false;
	return new Proxy(db, {
		get(target, prop, receiver) {
			if (prop !== 'collection') return Reflect.get(target, prop, receiver);
			return (name: string, options?: Document) => {
				const collection = target.collection(name, options) as Collection;
				if (name !== 'oauthGrants') return collection;
				return new Proxy(collection, {
					get(c, p) {
						const value = Reflect.get(c, p, c);
						if (p !== method) {
							return typeof value === 'function' ? value.bind(c) : value;
						}
						return async (...args: unknown[]) => {
							if (!fired && when === 'before') {
								fired = true;
								await hook();
							}
							const result = await (
								value as (...a: unknown[]) => Promise<unknown>
							).apply(c, args);
							if (!fired) {
								fired = true;
								await hook();
							}
							return result;
						};
					},
				});
			};
		},
	});
}

describe('a revoked grant id never stands again', () => {
	it('keeps a grant revoked when the revoke lands just before the upsert update', async () => {
		const db = server.client.db('grantRaceA');
		await syncMongoOAuth(db);
		const plain = createMongoOAuth(db);
		const userId = mintId(T0);
		const original = await plain.upsertGrant(grantOf(mintId(T0), userId));
		const racing = createMongoOAuth(
			seamed(db, 'findOneAndUpdate', 'before', async () => {
				await plain.revokeGrant(original.id, new Date(T0 + 1000));
			}),
		);
		const next = await racing.upsertGrant(
			grantOf(mintId(T0), userId, ['read', 'write']),
		);
		const old = await plain.findGrant(original.id);
		// The revoke is never undone: the old id is revoked or gone, never standing.
		expect(old === null || old.revokedAt !== null).toBe(true);
		// The upsert still answers a standing grant, under a new id.
		expect(next.revokedAt).toBeNull();
		expect(next.id).not.toBe(original.id);
		expect((await plain.findGrant(next.id))?.revokedAt).toBeNull();
	}, 60_000);

	it('never inserts an offered id that was revoked and deleted by a concurrent upsert', async () => {
		const db = server.client.db('grantRaceB');
		await syncMongoOAuth(db);
		const plain = createMongoOAuth(db);
		const userId = mintId(T0);
		const original = await plain.upsertGrant(grantOf(mintId(T0), userId));
		await plain.revokeGrant(original.id, new Date(T0 + 1000));
		// Another upsert deletes the revoked row first: the seam is right after
		// this upsert's own delete found it, so the hook replays the deletion.
		const racing = createMongoOAuth(
			seamed(db, 'findOneAndDelete', 'after', async () => {
				await plain.upsertGrant(grantOf(mintId(T0), userId));
			}),
		);
		// The offered id is the revoked one (a device approval carries it).
		const next = await racing.upsertGrant(grantOf(original.id, userId));
		expect(next.id).not.toBe(original.id);
		const old = await plain.findGrant(original.id);
		expect(old === null || old.revokedAt !== null).toBe(true);
		expect(
			(await plain.findUserGrant(userId, 'client-1', RESOURCE))?.revokedAt,
		).toBeNull();
	}, 60_000);

	it('keeps an offered id only when no row holds it: a second upsert offering the removed id, right after the first one deleted it', async () => {
		const db = server.client.db('grantRaceE');
		await syncMongoOAuth(db);
		const plain = createMongoOAuth(db);
		const userId = mintId(T0);
		const original = await plain.upsertGrant(grantOf(mintId(T0), userId));
		await plain.revokeGrant(original.id, new Date(T0 + 1000));
		let second: OAuthGrantRecord | undefined;
		const racing = createMongoOAuth(
			seamed(db, 'findOneAndDelete', 'after', async () => {
				second = await plain.upsertGrant(grantOf(original.id, userId));
			}),
		);
		await racing.upsertGrant(grantOf(original.id, userId));
		// The store keeps an offered id that no row holds, so the second upsert
		// may land under it: the contract is the caller's. The server never
		// offers the id of a grant that may be revoked (`settleApproval` offers
		// a new id when it updates a standing grant), which is what the device spec
		// of grant.reapprove.spec.ts checks ("refuses a device approval decided on
		// a standing grant that was revoked and deleted before it settled"). At most one grant stands for the key either way.
		expect(second).toBeDefined();
		expect(
			(await plain.listUserGrants(userId)).filter((g) => g.revokedAt === null),
		).toHaveLength(1);
	}, 60_000);

	it('never gives a revoked id back when it is offered again', async () => {
		const db = server.client.db('grantRaceD');
		await syncMongoOAuth(db);
		const store = createMongoOAuth(db);
		const userId = mintId(T0);
		const original = await store.upsertGrant(grantOf(mintId(T0), userId));
		await store.revokeGrant(original.id, new Date(T0 + 1000));
		const next = await store.upsertGrant(grantOf(original.id, userId));
		expect(next.id).not.toBe(original.id);
		expect((await store.findGrant(original.id))?.revokedAt ?? 'gone').toBe(
			'gone',
		);
	}, 60_000);

	it('closes the tokens raced past a deleted grant on a second revoke', async () => {
		const db = server.client.db('grantRaceC');
		await syncMongoOAuth(db);
		const store = createMongoOAuth(db);
		const userId = mintId(T0);
		const original = await store.upsertGrant(grantOf(mintId(T0), userId));
		await store.revokeGrant(original.id, new Date(T0 + 1000));
		// The re-approval deletes the revoked row; a refresh rotated across
		// the first revoke stored its token under the old id.
		await store.upsertGrant(grantOf(mintId(T0), userId));
		await store.insertAccessToken({
			tokenHash: 'raced-access',
			grantId: original.id,
			userId,
			clientId: 'client-1',
			resource: RESOURCE,
			scopes: ['read'],
			createdAt: new Date(T0 + 500),
			expiresAt: new Date(T0 + 3_600_000),
			revokedAt: null,
		});
		expect(await store.revokeGrant(original.id, new Date(T0 + 2000))).toBe(
			false,
		);
		const token = await store.findAccessToken('raced-access');
		expect(token?.revokedAt).not.toBeNull();
	}, 60_000);
});
