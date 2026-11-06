import type { PgDatabase } from '@softistx/drizzle/pg';
import { SQL } from 'bun';
import { drizzle as overBunSql } from 'drizzle-orm/bun-sql';
import { drizzle as overPg } from 'drizzle-orm/node-postgres';
import { drizzle as overPostgresJs } from 'drizzle-orm/postgres-js';
import { Pool } from 'pg';
import postgres from 'postgres';
import { retried } from './shared';

/**
 * The Drizzle instance the stores run on, over the driver `JANUS_DRIVER`
 * names: `bun-sql` (the default), `node-postgres` or `postgres-js`. Each
 * shapes results, dates and errors its own way, and a `Date` one driver takes
 * in a `sql` template another refuses — so CI runs the suites over all three.
 */
export function driven(
	url: string,
): Promise<{ readonly db: PgDatabase; close(): Promise<void> }> {
	return retried(
		() => drivenOnce(url),
		(over) => over.ping(),
		(over) => over.close(),
	);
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
