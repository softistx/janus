import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { janus, mintId, StoreConflict, scryptHasher } from '@softistx/janus';
import { defineModel, permissions } from '@softistx/janus/permissions';
import { z } from 'zod';
import { startMongo, type TestServer } from '../test/server';
import { createMongoAdapter, syncMongoAdapter } from './adapter';

let server: TestServer;

beforeAll(async () => {
	server = await startMongo();
}, 120_000);

// Stopping the replica set waits on mongod, which a loaded machine slows past 5 s.
afterAll(async () => {
	await server.stop();
}, 120_000);

describe('createMongoAdapter()', () => {
	it('wires both sides with one spread: deleting a user deletes their tuples', async () => {
		const db = server.client.db('janusAdapter');
		await syncMongoAdapter(db);
		const mongo = createMongoAdapter(db);
		const auth = janus({
			user: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
			hasher: scryptHasher({ cost: 10 }),
			...mongo,
		});
		const access = permissions({
			model: defineModel({
				subjects: auth.types,
				types: { note: { related: { owners: ['user'] } } },
			}),
			store: mongo.relations,
		});
		const { user } = await auth.signUp({
			email: 'ada@example.test',
			password: 'correct horse',
		});
		const note = { type: 'note', id: 'n1' } as const;
		await access.grant(note, 'owners', user);
		expect(await access.can(user, 'owners', note)).toBe(true);

		expect(await auth.delete(user)).toBe(true);

		// The tuple went with the user: the relation store was wired into janus().
		expect(await access.can(user, 'owners', note)).toBe(false);
		await db.dropDatabase();
	});

	it('creates a user under the id it is given, and refuses an id a user holds', async () => {
		const db = server.client.db('janusAdapterCreateId');
		await syncMongoAdapter(db);
		const auth = janus({
			user: z.strictObject({ email: z.email() }),
			password: { login: 'email' },
			hasher: scryptHasher({ cost: 10 }),
			...createMongoAdapter(db),
		});
		const id = mintId(Date.UTC(2020, 0, 1));

		const user = await auth.create({ email: 'ada@example.test' }, { id });

		expect(user.id).toBe(id);
		expect((await auth.find(id))?.email).toBe('ada@example.test');
		const error = await auth
			.create({ email: 'bob@example.test' }, { id })
			.catch((caught: unknown) => caught);
		expect(error).toBeInstanceOf(StoreConflict);
		expect(await auth.find(id)).toMatchObject({ email: 'ada@example.test' });
		await db.dropDatabase();
	});

	it('creates a user with several fields under the id it is given', async () => {
		const db = server.client.db('janusAdapterCreateIdFields');
		await syncMongoAdapter(db);
		const auth = janus({
			user: z.strictObject({
				email: z.email(),
				name: z.string(),
				address: z.strictObject({ street: z.string(), city: z.string() }),
			}),
			password: { login: 'email' },
			hasher: scryptHasher({ cost: 10 }),
			...createMongoAdapter(db),
		});
		const id = mintId(Date.UTC(2020, 0, 1));

		const user = await auth.create(
			{
				email: 'ada@example.test',
				name: 'Ada',
				address: { street: 'Rue 1', city: 'Paris' },
				password: 'correct horse',
			},
			{ id },
		);

		expect(user.id).toBe(id);
		expect((await auth.find(id))?.name).toBe('Ada');
		await db.dropDatabase();
	});
});

describe('syncMongoAdapter()', () => {
	it('syncs the six collections, and a second run changes nothing', async () => {
		const db = server.client.db('janusAdapterSync');
		const first = await syncMongoAdapter(db);
		expect(first.map((report) => [report.name, report.created])).toEqual([
			['users', true],
			['sessions', true],
			['tokens', true],
			['socialLinks', true],
			['passkeys', true],
			['relations', true],
		]);

		const second = await syncMongoAdapter(db);
		expect(second.every((report) => !report.created)).toBe(true);
		expect(second.flatMap((report) => report.indexes.created)).toEqual([]);
		await db.dropDatabase();
	});
});
