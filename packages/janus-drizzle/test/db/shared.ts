import type { PgDatabase } from '@softistx/drizzle/pg';
import {
	generateDrizzleJson,
	generateMigration,
} from 'drizzle-kit/api-postgres';
import { defineJanusTables, type JanusTablesOptions } from '../../src/tables';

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

/** The DDL of each layout, generated once: `''` is the unprefixed one, `+phone` with the phone's column. */
const ddls = new Map<string, Promise<string>>();

export function ddlOf(options: JanusTablesOptions): Promise<string> {
	const key = `${options.schema?.schemaName ?? ''}${options.phone === true ? '+phone' : ''}`;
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
	| 'passkeys'
	| 'invitations'
	| 'api_keys'
	| 'relations';

/** What a spec gets: a Drizzle instance, a raw `exec`, and the two faults. */
export interface TestDatabase {
	readonly db: PgDatabase;
	exec(statements: string): Promise<void>;
	takeAway(table: Table): Promise<void>;
	refuseWrites(table: Table): Promise<void>;
	close(): Promise<void>;
}

/**
 * Runs `open`, then `ping` on what it opened; a refusal retries on a fresh
 * one, up to four times. Docker Desktop's published port refuses or stalls a
 * connect now and then (a raw TCP connect to it measured 1-2 s, and
 * "connection refused" after ~7.8 s in a suite run, with the server's log
 * clean: softistx/janus#418). Only the harness's own setup connects use
 * it; a spec's own queries are never retried.
 */
export async function retried<T>(
	open: () => T | Promise<T>,
	ping: (opened: T) => Promise<unknown>,
	close: (opened: T) => Promise<unknown>,
): Promise<T> {
	let last: unknown;
	for (let attempt = 0; attempt < 4; attempt += 1) {
		const opened = await open();
		try {
			await ping(opened);
			return opened;
		} catch (error) {
			last = error;
			await close(opened).catch(() => {});
		}
	}
	throw last;
}

export function faultsOver(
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
