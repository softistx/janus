import { PGlite } from '@electric-sql/pglite';
import type { PgDatabase } from '@softistx/drizzle/pg';
import { SQL } from 'bun';
import {
	generateDrizzleJson,
	generateMigration,
} from 'drizzle-kit/api-postgres';
import { drizzle as overBunSql } from 'drizzle-orm/bun-sql';
import { drizzle as overPg } from 'drizzle-orm/node-postgres';
import { drizzle } from 'drizzle-orm/pglite';
import { drizzle as overPostgresJs } from 'drizzle-orm/postgres-js';
import { Pool } from 'pg';
import postgres from 'postgres';
import { defineJanusTables, type JanusTablesOptions } from '../src/tables';

/**
 * The DDL drizzle-kit writes for the exported tables — what an application's
 * migration will hold — so the specs never run on a schema of their own.
 */
async function migration(options: JanusTablesOptions): Promise<string> {
	const empty = await generateDrizzleJson({});
	// The schema is exported beside the tables, as the application's file does.
	const current = await generateDrizzleJson({
		...(options.schema === undefined ? {} : { janus: options.schema }),
		...defineJanusTables(options),
	});
	return (await generateMigration(empty, current)).join(';\n');
}

/** The DDL of each layout, generated once: `''` is the unprefixed one. */
const ddls = new Map<string, Promise<string>>();

function ddlOf(options: JanusTablesOptions): Promise<string> {
	const key = options.schema?.schemaName ?? '';
	let ddl = ddls.get(key);
	if (ddl === undefined) {
		ddl = migration(options);
		ddls.set(key, ddl);
	}
	return ddl;
}

/** Every table a fault can take away. */
export type Table =
	| 'users'
	| 'sessions'
	| 'tokens'
	| 'social_links'
	| 'relations';

/**
 * A real PostgreSQL, in memory, in process: PGlite, as `@softistx/drizzle`'s own
 * specs run on. One per case, migrated with drizzle-kit's DDL.
 *
 * `takeAway(table)` renames a table, so every statement on it is refused by
 * PostgreSQL itself — `42P01`, undefined table. `refuseWrites(table)` leaves
 * it readable and has a trigger raise on every insert, update and delete. What
 * is proven either way is what the adapter does with a real driver error, not
 * with a wrapper that throws.
 */
export async function openTestDb(
	options: JanusTablesOptions = {},
): Promise<TestDatabase> {
	const server = process.env['JANUS_POSTGRES_URL'];
	return server === undefined
		? openPglite(options)
		: openServer(server, options);
}

/** What a spec gets: a Drizzle instance, a raw `exec`, and the two faults. */
export interface TestDatabase {
	readonly db: PgDatabase;
	exec(statements: string): Promise<void>;
	takeAway(table: Table): Promise<void>;
	refuseWrites(table: Table): Promise<void>;
	close(): Promise<void>;
}

async function openPglite(options: JanusTablesOptions): Promise<TestDatabase> {
	const client = new PGlite();
	await client.exec(await ddlOf(options));
	const exec = async (statements: string) => {
		await client.exec(statements);
	};
	return {
		db: drizzle({ client }),
		exec,
		...faultsOver(exec, options),
		close: () => client.close(),
	};
}

let opened = 0;

/**
 * One admin connection for the whole process, opened on first use. Opening a
 * connection per case added a TCP connect and a close per case, and Docker
 * Desktop's published port stalls or refuses connects under that churn
 * (softistx/nxgt-janus#418). Bun ends the process with the run.
 */
let shared: SQL | undefined;

function adminOf(url: string): SQL {
	shared ??= new SQL(url, { max: 1 });
	return shared;
}

/**
 * A fresh database per case on a real server — **what PGlite cannot prove**:
 * PGlite runs one connection, so twenty concurrent `consumeToken` calls are
 * serialised there, and a lock that is missing is never missed. The database
 * is created with ICU's `en-US` collation, under which `B` sorts after `a`,
 * so a key that is not `collate "C"` pages out of order.
 *
 * `JANUS_POSTGRES_URL=postgres://postgres:janus@localhost:55432/postgres bun test src`
 */
async function openServer(
	url: string,
	options: JanusTablesOptions,
): Promise<TestDatabase> {
	opened += 1;
	const name = `janus_case_${process.pid}_${opened}`;
	const admin = adminOf(url);
	await admin.unsafe(
		`create database ${name} template template0 locale_provider icu icu_locale 'en-US'`,
	);
	const target = new URL(url);
	target.pathname = `/${name}`;
	const client = new SQL(target.toString());
	await client.unsafe(await ddlOf(options)).simple();
	const exec = async (statements: string) => {
		await client.unsafe(statements).simple();
	};
	const over = await driven(target.toString());
	return {
		db: over.db,
		exec,
		...faultsOver(exec, options),
		close: async () => {
			await over.close();
			await client.close();
			await disconnected(admin, name);
			await admin.unsafe(`drop database ${name} with (force)`);
		},
	};
}

/**
 * Waits, up to two seconds, until no connection to `name` is left. A pool's
 * `end()` can resolve before its sockets close: node-postgres's does, on Node
 * and on Bun from 1.4.3, measured on 2026-10-14. A drop `with (force)`
 * landing then ends those backends, and the error PostgreSQL sends reaches a
 * client nobody listens to any more — an unhandled error that fails the
 * next case, then "too many clients" for the rest. Bun 1.4.2 dropped that
 * message; Node never did. `with (force)` stays for a connection a spec
 * itself leaked.
 */
async function disconnected(admin: SQL, name: string): Promise<void> {
	for (let waited = 0; waited < 2000; waited += 20) {
		const [row] =
			await admin`select count(*)::int as n from pg_stat_activity where datname = ${name}`;
		if (row.n === 0) return;
		await Bun.sleep(20);
	}
}

/**
 * The Drizzle instance the stores run on, over the driver `JANUS_DRIVER`
 * names: `bun-sql` (the default), `node-postgres` or `postgres-js`. Each
 * shapes results, dates and errors its own way, and a `Date` one driver takes
 * in a `sql` template another refuses — so CI runs the suites over all three.
 */
async function driven(
	url: string,
): Promise<{ readonly db: PgDatabase; close(): Promise<void> }> {
	// Docker Desktop's published port refuses or stalls a connect now and then
	// (a raw TCP connect to it measured 1–2 s, and "connection refused" in a
	// suite run, with the server's log clean: softistx/nxgt-janus#418). The
	// first connection of a case is therefore made here, checked, and retried
	// on a fresh client, so the case itself never meets the refusal.
	let last: unknown;
	for (let attempt = 0; attempt < 4; attempt += 1) {
		const over = await drivenOnce(url);
		try {
			await over.ping();
			return over;
		} catch (error) {
			last = error;
			await over.close().catch(() => {});
		}
	}
	throw last;
}

async function drivenOnce(url: string): Promise<{
	readonly db: PgDatabase;
	ping(): Promise<unknown>;
	close(): Promise<void>;
}> {
	const driver = process.env['JANUS_DRIVER'] ?? 'bun-sql';
	switch (driver) {
		case 'bun-sql': {
			const client = new SQL(url);
			return {
				db: overBunSql({ client }),
				ping: () => client`select 1`,
				close: () => client.close(),
			};
		}
		case 'node-postgres': {
			const client = new Pool({ connectionString: url });
			return {
				db: overPg({ client }),
				ping: () => client.query('select 1'),
				close: () => client.end(),
			};
		}
		case 'postgres-js': {
			const client = postgres(url, { onnotice: () => {} });
			return {
				db: overPostgresJs({ client }),
				ping: () => client`select 1`,
				close: () => client.end(),
			};
		}
		default:
			throw new TypeError(`JANUS_DRIVER: no driver named ${driver}`);
	}
}

function faultsOver(
	exec: (statements: string) => Promise<void>,
	{ schema }: JanusTablesOptions,
) {
	const qualified = (table: Table) =>
		schema === undefined ? table : `${schema.schemaName}.${table}`;
	return {
		takeAway: (table: Table) =>
			exec(`alter table ${qualified(table)} rename to ${table}_away`),
		refuseWrites: (table: Table) =>
			exec(`
				create or replace function janus_refuse() returns trigger
					language plpgsql as $$ begin raise exception 'refused'; end $$;
				create trigger janus_refuse before insert or update or delete
					on ${qualified(table)} for each statement execute function janus_refuse();
			`),
	};
}
