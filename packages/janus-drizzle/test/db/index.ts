import type { JanusTablesOptions } from '../../src/tables';
import { openPglite } from './pglite';
import { openServer } from './server';
import type { TestDatabase } from './shared';

export type { Table, TestDatabase } from './shared';

/**
 * The database a spec runs on: PGlite, or the real server `JANUS_POSTGRES_URL`
 * names. See `pglite.ts` and `server.ts`.
 */
export async function openTestDb(
	options: JanusTablesOptions = {},
): Promise<TestDatabase> {
	const server = process.env['JANUS_POSTGRES_URL'];
	return server === undefined
		? openPglite(options)
		: openServer(server, options);
}
