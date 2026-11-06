import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import type { JanusTablesOptions } from '../../src/tables';
import { ddlOf, faultsOver, type TestDatabase } from './shared';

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
export async function openPglite(
	options: JanusTablesOptions,
): Promise<TestDatabase> {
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
