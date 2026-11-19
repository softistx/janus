import {
	createMongoAdapter,
	createMongoApiKeys,
	syncMongoAdapter,
	syncMongoApiKeys,
} from '@softistx/janus-mongo';
import { connectMongo, type SyncReport } from '@softistx/mongo';
import { type Db, MongoRuntimeError } from 'mongodb';
import type { HealthOf } from '../shared/health';
import { timed } from '../shared/health';
import { assembleKit, type Closers, type KitOf } from '../shared/kit';
import { isUriConflict } from '../shared/uri-conflict';
import {
	checkConfig,
	type KitConfig,
	type MongoConfig,
	mongoDatabase,
} from './config';

/** What `ping` answers: `{ ok, mongo, redis? }`. */
export type Health = HealthOf<'mongo'>;

/** What `connectKit` answers: `auth`, `access` when configured, and the rest. */
export type Kit<A extends object, P extends object> = KitOf<A, P, Db, 'mongo'>;

/**
 * Opens the connections, checks that Janus's collections are in sync, and
 * builds `auth` and `access` over them.
 *
 * ```ts
 * export const kit = await connectKit(config);
 * const current = await kit.auth.authenticate(request);
 * await kit.close(); // or `await using kit = await connectKit(config)`
 * ```
 *
 * **It fails here, not at the first sign-in**: a MongoDB that does not
 * answer, or a collection or index `syncMongoAdapter` has not created,
 * rejects with an `Error` naming what to do — a URL the driver cannot read,
 * with a `TypeError` — after closing whatever it had opened. Collections that
 * only differ from these definitions start, with a process warning.
 */
export async function connectKit<
	A extends object,
	P extends object = never,
	const WithApiKeys extends boolean = false,
>(config: KitConfig<A, P, WithApiKeys>): Promise<Kit<A, P>> {
	checkConfig(config, 'connectKit');
	return await assembleKit(config, async (closers) => {
		const { db, opened } = await openMongo(config.mongo, closers);
		const withApiKeys = config.apiKeys === true;
		await assertSynced(db, opened, withApiKeys);
		const { store, relations } = createMongoAdapter(db);
		return {
			database: mongoDatabase,
			db,
			store,
			relations,
			...(withApiKeys ? { apiKeyStore: createMongoApiKeys(db) } : {}),
			probe: (timeoutMs) => timed(() => db.command({ ping: 1 }), timeoutMs),
		};
	});
}

async function openMongo(
	mongo: MongoConfig,
	closers: Closers,
): Promise<{ db: Db; opened: boolean }> {
	if (mongo.url === undefined) return { db: mongo.db, opened: false };
	const connection = await connectMongo(mongo.url, {
		serverSelectionTimeoutMS: 5_000,
		...mongo.clientOptions,
	}).catch((cause: unknown) => {
		// A refused configuration — this URL already connected with other
		// options — is not an outage: it passes through as it is. Before
		// @softistx/mongo 0.30 it is a TypeError, from 0.30 a UriConflictError
		// with code URI_CONFLICT; the peer range accepts both.
		if (cause instanceof TypeError || isUriConflict(cause)) throw cause;
		// Nor is a URL the driver cannot read, refused before any server is
		// contacted — as Bun's `SQL` refuses one for `/drizzle`. Never quoted:
		// it may hold a password. `mongodb-connection-string-url` throws a
		// `MongoParseError` of its own, not the driver's class — measured — so
		// it is matched by name.
		if (
			cause instanceof MongoRuntimeError ||
			(cause instanceof Error && cause.name === 'MongoParseError')
		) {
			throw new TypeError(
				'connectKit: `mongo.url` is not a connection string the driver can read.',
				{ cause },
			);
		}
		throw new Error(
			'connectKit: MongoDB did not answer. Check `mongo.url`, and that the server is reachable.',
			{ cause },
		);
	});
	closers.push(() => connection.close());
	return { db: connection.db, opened: true };
}

/**
 * The six collections (seven with `apiKeys: true`), compared with
 * `@softistx/janus-mongo`'s definitions and nothing written. A missing collection is worse here than a missing table:
 * MongoDB creates it on the first write, **without the unique index on
 * logins**, and two users could then share one.
 */
async function assertSynced(db: Db, opened: boolean, withApiKeys: boolean) {
	let reports: SyncReport[];
	try {
		reports = [
			...(await syncMongoAdapter(db, { dryRun: true })),
			...(withApiKeys ? await syncMongoApiKeys(db, { dryRun: true }) : []),
		];
	} catch (cause) {
		throw new Error(
			opened
				? 'connectKit: MongoDB did not answer. Check `mongo.url`, and that the server is reachable.'
				: 'connectKit: the Db in `mongo.db` did not answer.',
			{ cause },
		);
	}
	const unsafeReports = reports.filter((report) => unsafe(report).length > 0);
	const missing = unsafeReports.map(
		(report) => `${report.name} (${unsafe(report).join(', ')})`,
	);
	if (missing.length > 0) {
		throw new Error(
			`connectKit: Janus's collections are not in sync with @softistx/janus-mongo: ${missing.join(', ')}. Run ${syncHint(unsafeReports)}, a deployment step, against the database \`mongo\` names.`,
		);
	}
	const driftedReports = reports.filter((report) => drift(report).length > 0);
	const drifted = driftedReports.map(
		(report) => `${report.name} (${drift(report).join(', ')})`,
	);
	if (drifted.length > 0) {
		process.emitWarning(
			`connectKit: Janus's collections differ from this @softistx/janus-mongo's definitions: ${drifted.join(', ')}. Run ${syncHint(driftedReports)} once every instance runs this version.`,
			{ code: 'JANUS_KIT_COLLECTIONS_DRIFTED' },
		);
	}
}

/**
 * The sync call that fixes these reports: `syncMongoApiKeys` owns the
 * `apiKeys` collection, `syncMongoAdapter` the other six.
 */
function syncHint(reports: SyncReport[]): string {
	const apiKeys = reports.some((report) => report.name === 'apiKeys');
	const others = reports.some((report) => report.name !== 'apiKeys');
	if (!apiKeys) return 'syncMongoAdapter(db)';
	return others
		? 'syncMongoAdapter(db) and syncMongoApiKeys(db)'
		: 'syncMongoApiKeys(db)';
}

/**
 * What would make the stores unsafe: a missing collection, or a missing
 * index — the login index keeps two users from sharing a login. It stops
 * the kit.
 */
function unsafe(report: SyncReport): string[] {
	if (report.created) return ['missing'];
	return report.indexes.created.length > 0 ? ['indexes'] : [];
}

/**
 * What differs from this process's definitions, in either direction: a
 * validator, an option, an index with other options. **Only a warning**: in a
 * rolling deploy, or a rollback, the previous release meets the next one's
 * collections, and must still start.
 */
function drift(report: SyncReport): string[] {
	if (report.created) return [];
	const differs: string[] = [];
	if (report.validator !== 'unchanged') differs.push('validator');
	if (
		report.options.changed.length > 0 ||
		report.options.immutable.length > 0
	) {
		differs.push('options');
	}
	if (report.indexes.recreated.length > 0) differs.push('indexes');
	return differs;
}
