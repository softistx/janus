import { describe, expect, it } from 'bun:test';
import { ada } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import type { StoreConflict, UserInvalidError } from '../../errors/janus-error';
import { mintId } from '../../ids/id';
import { setup } from '../events.fixtures';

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
