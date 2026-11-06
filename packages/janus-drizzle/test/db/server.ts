import { afterAll } from 'bun:test';
import { SQL } from 'bun';
import type { JanusTablesOptions } from '../../src/tables';
import { driven } from './drivers';
import { ddlOf, faultsOver, retried, type TestDatabase } from './shared';

let opened = 0;

/**
 * One admin connection per spec file, opened on first use and closed after
 * it. A connection per case added a TCP connect and a close per case, and
 * Docker Desktop's published port stalls or refuses connects under that
 * churn (softistx/nxgt-janus#418).
 */
let shared: SQL | undefined;

afterAll(async () => {
	const admin = shared;
	shared = undefined;
	await admin?.close();
});

async function adminOf(url: string): Promise<SQL> {
	shared ??= await retried(
		() => new SQL(url, { max: 1 }),
		(admin) => admin`select 1`,
		(admin) => admin.close(),
	);
	return shared;
}

/**
 * A fresh database per case on a real server — **what PGlite cannot prove**:
 * PGlite runs one connection, so twenty concurrent `consumeToken` calls are
 * serialised there, and a lock that is missing is never missed. The database
 * is created with ICU's `en-US` collation, under which `B` sorts after `a`,
 * so a key that is not `collate "C"` pages out of order.
 *
 * `JANUS_POSTGRES_URL=postgres://postgres:janus@localhost:55432/postgres bun test --timeout=30000 src`
 */
export async function openServer(
	url: string,
	options: JanusTablesOptions,
): Promise<TestDatabase> {
	opened += 1;
	const name = `janus_case_${process.pid}_${opened}`;
	const admin = await adminOf(url);
	await admin.unsafe(
		`create database ${name} template template0 locale_provider icu icu_locale 'en-US'`,
	);
	const target = new URL(url);
	target.pathname = `/${name}`;
	const client = await retried(
		() => new SQL(target.toString()),
		(c) => c`select 1`,
		(c) => c.close(),
	);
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
