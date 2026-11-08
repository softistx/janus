import { PGlite } from '@electric-sql/pglite';
import type { PgDatabase } from '@softistx/drizzle/pg';
import {
	defineJanusTables,
	type JanusTablesOptions,
} from '@softistx/janus-drizzle';
import {
	generateDrizzleJson,
	generateMigration,
} from 'drizzle-kit/api-postgres';
import { drizzle } from 'drizzle-orm/pglite';

/**
 * The DDL drizzle-kit writes for Janus's tables, in either layout: what an
 * application's migration holds.
 */
/** Janus's table options, plus `omit` to leave the opt-in `invitations` out. */
type DdlOptions = JanusTablesOptions & { readonly omit?: 'invitations' };

export async function janusDdl(options: DdlOptions = {}) {
	const empty = await generateDrizzleJson({});
	const current = await generateDrizzleJson({
		...(options.schema === undefined ? {} : { janus: options.schema }),
		...tablesOf(options),
	});
	return (await generateMigration(empty, current)).join(';\n');
}

function tablesOf(options: DdlOptions) {
	const { omit, ...tablesOptions } = options;
	const { invitations, ...rest } = defineJanusTables(tablesOptions);
	return omit === 'invitations' ? rest : { ...rest, invitations };
}

/**
 * A PGlite database, migrated unless `migrated` is false; `omit` leaves the
 * opt-in `invitations` table out of the migration.
 */
export async function openPglite(
	options: DdlOptions & { readonly migrated?: boolean } = {},
): Promise<{ db: PgDatabase; close(): Promise<void> }> {
	const client = new PGlite();
	if (options.migrated !== false) {
		const { migrated: _, ...ddl } = options;
		await client.exec(await janusDdl(ddl));
	}
	return {
		db: drizzle({ client }) as unknown as PgDatabase,
		close: () => client.close(),
	};
}
