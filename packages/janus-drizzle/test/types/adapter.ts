/**
 * What the adapter refuses at compile time: each `@ts-expect-error` is a
 * plausible mistake that must not compile.
 */

import { Database } from 'bun:sqlite';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as overSqlite } from 'drizzle-orm/bun-sqlite';
import { pgSchema } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/pglite';
import {
	createDrizzleAdapter,
	createDrizzleApiKeys,
	createDrizzleInvitations,
	createDrizzleRelations,
	createDrizzleStores,
	defineJanusTables,
} from '../../src/index';

const client = new PGlite();
export const adapter = createDrizzleAdapter(drizzle({ client }));
const janus = pgSchema('janus');
const tables = defineJanusTables({ schema: janus });
// Must keep compiling: the tables a schema file exports, whole or in part.
export const inSchema = createDrizzleAdapter(drizzle({ client }), { tables });
export const authOnly = createDrizzleStores(drizzle({ client }), {
	tables: {
		users: tables.users,
		logins: tables.logins,
		sessions: tables.sessions,
		tokens: tables.tokens,
		socialLinks: tables.socialLinks,
		passkeys: tables.passkeys,
	},
});

// Must keep compiling: `socialLinks` is the one table that may be left out.
export const withoutSocial = createDrizzleStores(drizzle({ client }), {
	tables: {
		users: tables.users,
		logins: tables.logins,
		sessions: tables.sessions,
		tokens: tables.tokens,
	},
});
// Must keep compiling: the adapter takes the tables with or without the opt-in
// `invitations`, a literal or the whole result of `defineJanusTables`.
const { invitations: _invitations, ...withoutInvitations } = tables;
export const adapterWithout = createDrizzleAdapter(drizzle({ client }), {
	tables: withoutInvitations,
});
export const adapterLiteral = createDrizzleAdapter(drizzle({ client }), {
	tables: { ...tables },
});
export const adapterWith = createDrizzleAdapter(drizzle({ client }), {
	tables: { ...withoutInvitations, invitations: tables.invitations },
});
export const invitationsWith = createDrizzleInvitations(drizzle({ client }), {
	tables: { invitations: tables.invitations },
});
createDrizzleInvitations(drizzle({ client }), {
	// @ts-expect-error invitations is required by its own store
	tables: withoutInvitations,
});
const { apiKeys: _apiKeys, ...withoutApiKeys } = tables;
createDrizzleApiKeys(drizzle({ client }), {
	// @ts-expect-error apiKeys is required by its own store
	tables: withoutApiKeys,
});
// 7. any other table missing is still refused: tokens
createDrizzleStores(drizzle({ client }), {
	// @ts-expect-error tokens is missing
	tables: {
		users: tables.users,
		logins: tables.logins,
		sessions: tables.sessions,
	},
});
// @ts-expect-error 1. a connection string: the adapter connects to nothing
createDrizzleAdapter('postgres://localhost/app');
// @ts-expect-error 2. the driver's client, not the Drizzle instance over it
createDrizzleStores(client);
// @ts-expect-error 3. a Drizzle instance over SQLite: PostgreSQL only
createDrizzleRelations(overSqlite({ client: new Database(':memory:') }));
// @ts-expect-error 4. a schema's name: pass the `pgSchema` your schema file exports
defineJanusTables({ schema: 'janus' });
// @ts-expect-error 5. the schema given to the factory: pass the tables built in it
createDrizzleAdapter(drizzle({ client }), { schema: janus });
// @ts-expect-error 6. the tables bare, not as `{ tables }`
createDrizzleAdapter(drizzle({ client }), tables);

// The phone's column is on the users table of `{ phone: true }` alone, and
// those tables wire the stores like any others.
const phoneTables = defineJanusTables({ phone: true });
void phoneTables.users.phoneVerifiedAt;
createDrizzleStores(drizzle({ client }), { tables: phoneTables });
// @ts-expect-error 10. the phone's column read off tables defined without `phone: true`
void tables.users.phoneVerifiedAt;
