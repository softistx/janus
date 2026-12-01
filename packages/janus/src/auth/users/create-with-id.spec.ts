import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { ada, hasher, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import type { StoreConflict, UserInvalidError } from '../../errors/janus-error';
import { mintId } from '../../ids/id';
import { setup } from '../events.fixtures';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

describe('create with an id', () => {
	it('keeps the id it is given, in the store and in user.created', async () => {
		const { auth, received } = setup();
		const id = mintId(Date.UTC(2020, 0, 1));

		const user = await auth.create({ ...ada }, { id });

		expect(user.id).toBe(id);
		expect((await auth.find(id))?.id).toBe(id);
		expect(received.map((event) => event.userId)).toEqual([id]);
	});

	it('mints an id when none is given', async () => {
		const { auth } = setup();

		const user = await auth.create({ ...ada });

		expect(user.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
	});

	it('refuses an id that is not a UUIDv7, writing nothing', async () => {
		const { auth, received } = setup();

		const error = (await rejection(
			auth.create({ ...ada }, { id: 'not-an-id' }),
		)) as UserInvalidError;

		expect(error.code).toBe('USER_INVALID');
		expect(await auth.find('not-an-id')).toBeNull();
		expect(received).toEqual([]);
	});

	it('refuses an id a user holds, with the conflict a taken login raises', async () => {
		const { auth, received } = setup();
		const first = await auth.create({ ...ada });

		const error = (await rejection(
			auth.create({ ...ada, email: 'bob@example.test' }, { id: first.id }),
		)) as StoreConflict;

		expect(error.code).toBe('LOGIN_TAKEN');
		expect(error.on).toBe('login');
		expect((await auth.find(first.id))?.email).toBe(ada.email);
		expect(received).toHaveLength(1);
	});
});

describe('create with an id, against a store', () => {
	it('refuses an id a user took after the read, and emits nothing', async () => {
		const base = createMemoryStores();
		const rival = await setup(undefined, base).auth.create({
			...ada,
			email: 'rival@example.test',
		});
		const record = await base.users.findUser(rival.id);
		if (record === null) throw new Error('missing');
		const id = mintId(Date.UTC(2020, 0, 1));
		// The read finds nobody, then the write answers the rival's record.
		const racing = {
			...base,
			users: {
				...base.users,
				findUser: async () => null,
				insertUser: async () => ({ ...record, id }),
			},
		};
		const { auth, received } = setup(undefined, racing);

		const error = (await rejection(
			auth.create({ ...ada }, { id }),
		)) as StoreConflict;

		expect(error.code).toBe('LOGIN_TAKEN');
		expect(received).toEqual([]);
	});

	it('refuses an uppercase UUIDv7', async () => {
		const { auth } = setup();
		const id = mintId(Date.UTC(2020, 0, 1)).toUpperCase();

		const error = (await rejection(
			auth.create({ ...ada }, { id }),
		)) as UserInvalidError;

		expect(error.code).toBe('USER_INVALID');
	});

	it('accepts a store that answers the fields with their keys reordered', async () => {
		const base = createMemoryStores();
		const id = mintId(Date.UTC(2020, 0, 1));
		const reordering = {
			...base,
			users: {
				...base.users,
				insertUser: async (
					record: Parameters<typeof base.users.insertUser>[0],
				) => {
					const stored = await base.users.insertUser(record);
					return {
						...stored,
						fields: Object.fromEntries(Object.entries(stored.fields).reverse()),
					};
				},
			},
		};
		const { auth } = setup(undefined, reordering);

		const user = await auth.create({ ...ada }, { id });

		expect(user.id).toBe(id);
	});

	it('refuses an answer whose password hash is not the one written', async () => {
		const base = createMemoryStores();
		const id = mintId(Date.UTC(2020, 0, 1));
		const other = {
			...base,
			users: {
				...base.users,
				insertUser: async (
					record: Parameters<typeof base.users.insertUser>[0],
				) => {
					const stored = await base.users.insertUser(record);
					return stored.password === null
						? stored
						: {
								...stored,
								password: { ...stored.password, hash: 'another-hash' },
							};
				},
			},
		};
		const { auth, received } = setup(undefined, other);

		const error = (await rejection(
			auth.create({ ...ada, password }, { id }),
		)) as StoreConflict;

		expect(error.code).toBe('LOGIN_TAKEN');
		expect(received).toEqual([]);
	});

	it('accepts nested fields echoed with their keys reordered at every level', async () => {
		const base = createMemoryStores();
		const id = mintId(Date.UTC(2020, 0, 1));
		const reverse = (value: unknown): unknown =>
			value !== null && typeof value === 'object' && !Array.isArray(value)
				? Object.fromEntries(
						Object.entries(value)
							.reverse()
							.map(([key, inner]) => [key, reverse(inner)]),
					)
				: value;
		const reordering = {
			...base,
			users: {
				...base.users,
				insertUser: async (
					record: Parameters<typeof base.users.insertUser>[0],
				) => {
					const stored = await base.users.insertUser(record);
					return {
						...stored,
						fields: reverse(stored.fields) as typeof stored.fields,
					};
				},
			},
		};
		const auth = janus({
			user: z.strictObject({
				email: z.email(),
				name: z.string(),
				address: z.strictObject({ street: z.string(), city: z.string() }),
			}),
			password: { login: 'email' },
			store: reordering,
			hasher,
		});

		const user = await auth.create(
			{ ...ada, address: { street: 'Rue 1', city: 'Paris' } },
			{ id },
		);

		expect(user.id).toBe(id);
	});
});
