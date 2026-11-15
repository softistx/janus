/** The purge specs' shared setup: one Mongo server per spec file, a fresh database per case, and the seeds. Specs only — no case lives here. */

import { afterAll, beforeAll } from 'bun:test';
import { mintId } from '@softistx/janus';
import type { OAuthGrantRecord } from '@softistx/janus-oauth';
import { BSON, type Db } from 'mongodb';
import { startMongo, type TestServer } from '../test/server';
import {
	oauthCollections,
	oauthPartitionedCollections,
	syncMongoOAuth,
	syncMongoOAuthPartitioned,
} from './index';

/** The server of the spec file that called `useMongoServer()`. */
export let server: TestServer;
let opened = 0;

/** Starts one Mongo server for the spec file, and stops it after. */
export function useMongoServer(): void {
	beforeAll(async () => {
		server = await startMongo();
	}, 120_000);

	afterAll(async () => {
		await server.stop();
	}, 30_000);
}

export const at = new Date('2026-11-10T12:00:00Z');

/** Partitions that must survive a purge of `a`: another one, and names that only look like it. */
export const OTHERS = ['b', 'A', 'aa', 'a"', 'a","x', ' a', 'default'] as const;

/** A document as these specs seed and read it: a string key, and its partition when it has one. */
export type Seeded = Record<'_id', string> & {
	partition?: string;
	createdAt: Date;
};

export const names = (definitions: readonly { readonly name: string }[]) =>
	definitions.map((definition) => definition.name).sort();

export async function fresh(): Promise<Db> {
	opened += 1;
	const db = server.client.db(`oauthPurge${opened}`);
	await syncMongoOAuth(db);
	await syncMongoOAuthPartitioned(db);
	return db;
}

/**
 * One document per partition in **every** collection of the partitioned
 * layout, read from `oauthPartitionedCollections` and not from the purge's
 * own list, and one in every collection of the default layout. Written past
 * the validators: what matters here is where a document sits, not its shape.
 */
export async function seed(
	db: Db,
	partitions: readonly string[],
): Promise<void> {
	const raw = { bypassDocumentValidation: true };
	for (const { name } of oauthPartitionedCollections) {
		for (const partition of partitions) {
			await db.collection<Seeded>(name).insertOne(
				{
					_id: JSON.stringify([partition, `${name}-1`]),
					partition,
					createdAt: at,
				},
				raw,
			);
		}
	}
	for (const { name } of oauthCollections) {
		if (name === 'oauthSigningKeys') continue; // partitioned already, seeded above
		await db
			.collection<Seeded>(name)
			.insertOne({ _id: `${name}-1`, createdAt: at }, raw);
	}
}

/** Every document of both layouts, as canonical extended JSON: equal strings are equal bytes. */
export async function snapshot(db: Db, without?: string): Promise<string> {
	const all: Record<string, unknown[]> = {};
	for (const name of new Set([
		...names(oauthCollections),
		...names(oauthPartitionedCollections),
	])) {
		const documents = await db
			.collection<Seeded>(name)
			.find({}, { sort: { _id: 1 } })
			.toArray();
		all[name] = documents.filter(
			(document) => without === undefined || document.partition !== without,
		);
	}
	return BSON.EJSON.stringify(all, { relaxed: false });
}

export function grantOf(id: string): OAuthGrantRecord {
	return {
		id,
		userId: mintId(at.getTime()),
		clientId: 'client-1',
		resource: 'https://api.example.test/mcp',
		scopes: ['read'],
		createdAt: at,
		updatedAt: at,
		revokedAt: null,
	};
}
