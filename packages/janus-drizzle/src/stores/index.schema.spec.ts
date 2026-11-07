import { describe, expect, it } from 'bun:test';
import { type Id, mintId, type UserRecord } from '@softistx/janus';
import { pgSchema } from 'drizzle-orm/pg-core';
import { openTestDb } from '../../test/db';
import { createDrizzleAdapter } from '../adapter';
import { defineJanusTables } from '../tables';
import { createDrizzleStores } from './index';

const at = new Date('2026-01-01T00:00:00.000Z');

function user(logins: readonly string[]): UserRecord {
	return {
		id: mintId(),
		type: 'user',
		schemaVersion: '1',
		active: true,
		fields: {},
		logins,
		password: null,
		secondFactor: null,
		avatar: null,
		emailVerifiedAt: null,
		version: 0,
		createdAt: at,
		updatedAt: at,
	};
}

describe('createDrizzleAdapter(db, { tables }), in a schema of their own', () => {
	it("never touches the application's own tables of the same names", async () => {
		const janus = pgSchema('janus');
		const test = await openTestDb({ schema: janus });
		try {
			// The application's own `users`, `sessions`, `tokens` and
			// `relations` in `public`, refusing every write — even of no row.
			await test.exec(`
				create function decoy() returns trigger language plpgsql as
					$$ begin raise exception 'decoy touched'; end $$;
			`);
			for (const table of [
				'users',
				'logins',
				'sessions',
				'tokens',
				'relations',
			]) {
				await test.exec(`
					create table public.${table} (id text primary key);
					create trigger decoy before insert or update or delete
						on public.${table} for each statement execute function decoy();
				`);
			}

			const { store, relations } = createDrizzleAdapter(test.db, {
				tables: defineJanusTables({ schema: janus }),
			});
			const record = user(['ada@x.test']);
			await store.users.insertUser(record);
			expect(await store.users.findUser(record.id)).toEqual(record);
			const tuple = {
				object: { type: 'record', id: 'r1' },
				relation: 'owners',
				subject: { type: 'user', id: record.id },
			};
			await relations.write({ add: [tuple] });
			expect(await relations.has(tuple)).toBe(true);
			expect(await store.sessions.deleteUserSessions(record.id)).toBe(0);
			expect(await store.tokens.deleteUserTokens(record.id)).toBe(0);
			await relations.deleteEntity({ type: 'user', id: record.id });
			expect(await store.users.deleteUser(record.id)).toBe(true);
		} finally {
			await test.close();
		}
	});

	it('wires the socialLinks slot only when the tables passed define it', async () => {
		const test = await openTestDb();
		try {
			const tables = defineJanusTables();
			const { socialLinks: _, ...withoutSocial } = tables;

			expect(createDrizzleStores(test.db).socialLinks).toBeUndefined();
			expect(
				createDrizzleStores(test.db, { tables: withoutSocial }).socialLinks,
			).toBeUndefined();
			expect(
				createDrizzleStores(test.db, { tables }).socialLinks,
			).toBeDefined();
		} finally {
			await test.close();
		}
	});

	it('wires the passkeys slot only when the tables passed define it', async () => {
		const test = await openTestDb();
		try {
			const tables = defineJanusTables();
			const { passkeys: _, ...withoutPasskeys } = tables;

			expect(createDrizzleStores(test.db).passkeys).toBeUndefined();
			expect(
				createDrizzleStores(test.db, { tables: withoutPasskeys }).passkeys,
			).toBeUndefined();
			expect(createDrizzleStores(test.db, { tables }).passkeys).toBeDefined();
		} finally {
			await test.close();
		}
	});

	it('keeps a signature counter above 2^31 - 1, as an unsigned 32-bit one can be', async () => {
		const test = await openTestDb();
		try {
			const { passkeys } = createDrizzleStores(test.db, {
				tables: defineJanusTables(),
			});
			const record = {
				credentialId: 'big-counter',
				userId: 'u1' as Id,
				publicKey: 'pk',
				counter: 4_294_967_295,
				transports: ['usb'],
				aaguid: '00000000-0000-0000-0000-000000000000',
				backupEligible: false,
				backedUp: false,
				name: 'key',
				createdAt: new Date(),
				lastUsedAt: null,
			};

			expect((await passkeys?.insertPasskey(record))?.counter).toBe(
				4_294_967_295,
			);
		} finally {
			await test.close();
		}
	});

	it('deletes a user on a database without the social_links table when the slot is not wired', async () => {
		const test = await openTestDb();
		try {
			await test.exec('drop table social_links');
			const { users } = createDrizzleStores(test.db);
			const record = user(['bare@x.test']);
			await users.insertUser(record);

			expect(await users.deleteUser(record.id)).toBe(true);
		} finally {
			await test.close();
		}
	});

	it('records a use from counter 5 up to 2^32 - 1, then accepts the next from there', async () => {
		const test = await openTestDb();
		const { passkeys } = createDrizzleStores(test.db, {
			tables: defineJanusTables(),
		});
		const userId = mintId();
		const use = (counter: number) => ({
			counter,
			backedUp: false,
			lastUsedAt: new Date(),
		});

		await passkeys?.insertPasskey({
			credentialId: 'max-counter',
			userId,
			publicKey: 'pk',
			counter: 5,
			transports: ['usb'],
			aaguid: '00000000-0000-0000-0000-000000000000',
			backupEligible: false,
			backedUp: false,
			name: 'key',
			createdAt: new Date(),
			lastUsedAt: null,
		});
		await passkeys?.recordPasskeyUse(
			userId,
			'max-counter',
			use(4_294_967_295),
			5,
		);

		expect((await passkeys?.findPasskey('max-counter'))?.counter).toBe(
			4_294_967_295,
		);
		expect(
			await passkeys?.recordPasskeyUse(
				userId,
				'max-counter',
				use(4_294_967_295),
				4_294_967_295,
			),
		).not.toBeNull();
		await test.close();
	});
});
