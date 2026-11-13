import { type PgSchema, pgTable } from 'drizzle-orm/pg-core';
import { apiKeysTable } from './api-keys';
import type { TableFactory } from './columns';
import { invitationsTable } from './invitations';
import { loginsTable } from './logins';
import { passkeysTable } from './passkeys';
import { relationsTable } from './relations';
import { sessionsTable } from './sessions';
import { socialLinksTable } from './social-links';
import { tokensTable } from './tokens';
import { usersTable } from './users';

/**
 * The nine tables, as Drizzle definitions: **your migrations create them**.
 * Export them from the schema file drizzle-kit reads, and `drizzle-kit
 * generate` writes them into your next migration like any table of your own.
 *
 * **The names carry no prefix** — `users`, `logins`, `sessions`, `tokens`,
 * `social_links`, `passkeys`, `relations`, and the opt-in `invitations` and
 * `api_keys` — because the setup this package recommends is **a database of
 * its own**, backed up and restored on its own. Beside an application's own
 * tables, give them a PostgreSQL schema instead: `{ schema: pgSchema('janus') }`
 * makes them `janus.users` and the rest, and `pg_dump -n janus` backs them up
 * alone.
 *
 * Columns are `snake_case`, as PostgreSQL's own catalog and `@softistx/drizzle`'s
 * columns are: a camelCase column would have to be quoted in every query
 * written by hand. The records the stores answer are camelCase, as everywhere
 * in Janus.
 *
 * **What the tables hold is the port's record**, field by field. Nothing is
 * encoded, so a row read in `psql` reads like the record in the code.
 */

/** The tables of an optional slot: wired only when the application passes them. */
export type OptionalTable = 'socialLinks' | 'passkeys';

/** Where the tables live. */
export interface JanusTablesOptions {
	/**
	 * A PostgreSQL schema of their own, `pgSchema('janus')`, for a database the
	 * application's tables share. **Export it from the schema file too**:
	 * drizzle-kit writes `CREATE SCHEMA` only for a schema it finds exported.
	 * Absent, the tables are in the connection's `search_path`, `public` by
	 * default: the database of their own.
	 */
	readonly schema?: PgSchema;
}

/**
 * The nine tables, in the schema `options` names, or in none.
 *
 * ```ts
 * // src/janus/schema.ts — the schema file of Janus's own drizzle-kit config
 * export const { users, logins, sessions, tokens, socialLinks, passkeys, relations } = defineJanusTables();
 *
 * // or, in a database the application's tables share
 * export const janus = pgSchema('janus');
 * export const { users, logins, sessions, tokens, socialLinks, passkeys, relations } = defineJanusTables({ schema: janus });
 * ```
 *
 * Pass what the schema file exports to `createDrizzleAdapter` as `{ tables }`,
 * so the stores query the very tables your migration created.
 */
export function defineJanusTables(options: JanusTablesOptions = {}) {
	const { schema } = options;
	const table = (schema === undefined ? pgTable : schema.table) as TableFactory;
	const users = usersTable(table);
	const logins = loginsTable(table, users);
	const sessions = sessionsTable(table);
	const tokens = tokensTable(table);
	const socialLinks = socialLinksTable(table);
	const passkeys = passkeysTable(table);
	const relations = relationsTable(table);
	const invitations = invitationsTable(table);
	const apiKeys = apiKeysTable(table);
	return {
		users,
		logins,
		sessions,
		tokens,
		socialLinks,
		passkeys,
		relations,
		invitations,
		apiKeys,
	};
}

/** The nine tables `defineJanusTables` answers. */
export type JanusTables = ReturnType<typeof defineJanusTables>;

/**
 * Which tables the stores query: **the ones your schema file exports**, so
 * the migration and the stores cannot disagree. Absent, `defineJanusTables()`:
 * the tables in the connection's `search_path`.
 *
 * ```ts
 * // src/db/schema.ts
 * export const janus = pgSchema('janus');
 * export const janusTables = defineJanusTables({ schema: janus });
 * export const { users, logins, sessions, tokens, socialLinks, passkeys, relations } = janusTables;
 *
 * // where the adapter is wired
 * const postgres = createDrizzleAdapter(db, { tables: janusTables });
 * ```
 */
export interface DrizzleAdapterOptions<
	K extends keyof JanusTables = Exclude<
		keyof JanusTables,
		'invitations' | 'apiKeys'
	>,
> {
	/**
	 * `socialLinks` and `passkeys` are the tables that may be left out: the
	 * stores wire the optional `socialLinks` and `passkeys` slots only when
	 * they are here. `invitations` may be here or not for the adapter and the
	 * stores, which ignore it; `createDrizzleInvitations` requires it, as
	 * `DrizzleAdapterOptions<'invitations'>`; likewise `apiKeys` and
	 * `createDrizzleApiKeys`.
	 */
	readonly tables?: Pick<
		JanusTables,
		Exclude<K, OptionalTable | 'invitations' | 'apiKeys'>
	> &
		Partial<
			Pick<JanusTables, Extract<K, OptionalTable> | 'invitations' | 'apiKeys'>
		> &
		('invitations' extends K ? Pick<JanusTables, 'invitations'> : unknown) &
		('apiKeys' extends K ? Pick<JanusTables, 'apiKeys'> : unknown);
}
