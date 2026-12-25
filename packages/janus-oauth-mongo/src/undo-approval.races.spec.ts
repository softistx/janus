import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mintId } from '@softistx/janus';
import { hashOAuthSecret, type OAuthGrantRecord } from '@softistx/janus-oauth';
import type { Collection, Db, Document } from 'mongodb';
import { startMongo, type TestServer } from '../test/server';
import {
	createMongoOAuth,
	syncMongoOAuth,
	syncMongoOAuthPartitioned,
} from './index';

/**
 * Undoing an approval never writes over what happened meanwhile: each write is
 * one conditional command, so each race is driven right before it.
 */
const T0 = Date.UTC(2126, 0, 1);
const at = (ms: number) => new Date(T0 + ms);
const RESOURCE = 'https://api.example.test';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

afterAll(async () => {
	await server.stop();
}, 30_000);

function grantOf(scopes = ['read', 'write'], updatedAt = 0): OAuthGrantRecord {
	return {
		id: mintId(T0),
		userId: mintId(T0),
		clientId: 'client-1',
		resource: RESOURCE,
		scopes,
		createdAt: at(0),
		updatedAt: at(updatedAt),
		revokedAt: null,
	};
}

const codeFor = (grant: OAuthGrantRecord) => ({
	codeHash: hashOAuthSecret(`code-${grant.id}`),
	clientId: grant.clientId,
	userId: grant.userId,
	grantId: grant.id,
	redirectUri: 'https://app.example.test/cb',
	resource: grant.resource,
	scopes: [...grant.scopes],
	codeChallenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
	codeChallengeMethod: 'S256' as const,
	createdAt: at(0),
	expiresAt: at(60_000),
	consumedAt: null,
});

const deviceFor = (grant: OAuthGrantRecord) => ({
	deviceCodeHash: hashOAuthSecret(`device-${grant.id}`),
	userCodeHash: hashOAuthSecret(`user-${grant.id}`),
	clientId: grant.clientId,
	resource: grant.resource,
	scopes: [...grant.scopes],
	intervalMs: 5_000,
	lastPolledAt: null,
	status: 'pending' as const,
	createdAt: at(0),
	expiresAt: at(600_000),
	consumedAt: null,
});

/** A `Db` whose `collection` runs `hook` once, right before its first `method` call. */
function seamed(
	db: Db,
	collection: string,
	method: 'deleteOne' | 'updateOne',
	hook: () => Promise<unknown>,
): Db {
	let fired = false;
	return new Proxy(db, {
		get(target, prop, receiver) {
			if (prop !== 'collection') return Reflect.get(target, prop, receiver);
			return (name: string, options?: Document) => {
				const found = target.collection(name, options) as Collection;
				if (name !== collection) return found;
				return new Proxy(found, {
					get(c, p) {
						const value = Reflect.get(c, p, c);
						if (typeof value !== 'function') return value;
						if (p !== method) return value.bind(c);
						return async (...args: unknown[]) => {
							if (!fired) {
								fired = true;
								await hook();
							}
							return (value as (...a: unknown[]) => unknown).apply(c, args);
						};
					},
				});
			};
		},
	});
}

async function seeded(name: string) {
	const db = server.client.db(name);
	await syncMongoOAuth(db);
	const plain = createMongoOAuth(db);
	const grant = await plain.upsertGrant(grantOf());
	return { db, plain, grant };
}

const previous = { scopes: ['read'], updatedAt: at(-1_000) };

describe('an undo writes over nothing that happened meanwhile', () => {
	it('keeps a wider consent that lands just before the restore', async () => {
		const { db, plain, grant } = await seeded('undoRaceWider');
		const racing = createMongoOAuth(
			seamed(db, 'oauthGrants', 'updateOne', () =>
				plain.upsertGrant({
					...grant,
					scopes: ['read', 'write', 'admin'],
					updatedAt: at(1_000),
				}),
			),
		);

		expect(await racing.restoreGrant?.(grant, previous, at(2_000))).toBe(false);
		expect((await plain.findGrant(grant.id))?.scopes).toEqual([
			'read',
			'write',
			'admin',
		]);
	}, 60_000);

	it('keeps the revocation that lands just before the restore', async () => {
		const { db, plain, grant } = await seeded('undoRaceRevoke');
		const racing = createMongoOAuth(
			seamed(db, 'oauthGrants', 'updateOne', () =>
				plain.revokeGrant(grant.id, at(1_000)),
			),
		);

		expect(await racing.restoreGrant?.(grant, previous, at(2_000))).toBe(false);
		const held = await plain.findGrant(grant.id);
		expect(held?.revokedAt).toEqual(at(1_000));
		expect(held?.scopes).toEqual(['read', 'write']);
	}, 60_000);

	it('answers spent when the code is exchanged just before the withdrawal', async () => {
		const { db, plain, grant } = await seeded('undoRaceCode');
		const code = codeFor(grant);
		await plain.insertOAuthCode(code);
		const racing = createMongoOAuth(
			seamed(db, 'oauthCodes', 'deleteOne', () =>
				plain.consumeOAuthCode(code.codeHash, at(0)),
			),
		);

		expect(
			await racing.withdrawApproval?.(
				{ codeHash: code.codeHash },
				grant.id,
				at(1),
			),
		).toBe('spent');
		expect((await plain.consumeOAuthCode(code.codeHash, at(2))).status).toBe(
			'replayed',
		);
	}, 60_000);

	it('answers spent when the device is handed its tokens just before the withdrawal', async () => {
		const { db, plain, grant } = await seeded('undoRaceDevice');
		const device = deviceFor(grant);
		await plain.insertDeviceAuthorization?.(device);
		await plain.decideDeviceAuthorization?.(
			device.userCodeHash,
			{
				status: 'approved',
				userId: grant.userId,
				grantId: grant.id,
				scopes: grant.scopes,
			},
			at(0),
		);
		const racing = createMongoOAuth(
			seamed(db, 'oauthDeviceAuthorizations', 'updateOne', async () => {
				await plain.pollDeviceAuthorization?.(device.deviceCodeHash, at(0), {
					clientId: grant.clientId,
					resource: null,
				});
			}),
		);

		expect(
			await racing.withdrawApproval?.(
				{ deviceCodeHash: device.deviceCodeHash },
				grant.id,
				at(1),
			),
		).toBe('spent');
	}, 60_000);
});

describe('an undo stays in its partition', () => {
	it('neither withdraws nor restores the record of another partition', async () => {
		const db = server.client.db('undoPartitions');
		await syncMongoOAuthPartitioned(db);
		const mine = createMongoOAuth(db, { partition: 'a' });
		const other = createMongoOAuth(db, { partition: 'b' });
		const grant = await mine.upsertGrant(grantOf());
		const code = codeFor(grant);
		await mine.insertOAuthCode(code);
		const by = { codeHash: code.codeHash };

		expect(await other.withdrawApproval?.(by, grant.id, at(0))).toBe('absent');
		expect(await other.restoreGrant?.(grant, null, at(0))).toBe(false);
		expect((await mine.findGrant(grant.id))?.revokedAt).toBeNull();
		expect(await mine.withdrawApproval?.(by, grant.id, at(0))).toBe(
			'withdrawn',
		);
		expect(await mine.restoreGrant?.(grant, previous, at(0))).toBe(true);
		expect((await mine.findGrant(grant.id))?.scopes).toEqual(['read']);
	}, 60_000);
});
