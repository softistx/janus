import type { PgDatabase } from '@softistx/drizzle/pg';
import type { JanusStores } from '@softistx/janus';
import {
	type DrizzleAdapterOptions,
	defineJanusTables,
	type OptionalTable,
} from '../tables';
import type { IdentityTable } from './identity-tables';
import { passkeyStore } from './passkeys';
import { sessionStore } from './sessions';
import { socialLinkStore } from './social-links';
import { tokenStore } from './tokens';
import { userStore } from './users';

/**
 * The stores `janus()` takes — three, and the optional `socialLinks` and `passkeys` — over
 * one PostgreSQL database through Drizzle.
 *
 * ```ts
 * const db = drizzle(process.env.DATABASE_URL);
 * const auth = janus({ user, password: { login: 'email' }, store: createDrizzleStores(db), hasher });
 * ```
 *
 * **Every read is one statement**, whose absence is an empty result, turned
 * into `null` here; everything that arrives as a rejection is a failure. There
 * is no path on which an absence and an outage travel the same channel.
 *
 * **A user is written in one transaction** with its logins, whose table holds
 * their uniqueness — `@softistx/drizzle`'s `withTransaction`, inside the method,
 * as rule 5 allows. Every other write is one statement.
 *
 * `sessions.deleteExpiredSessions` is implemented: PostgreSQL has no TTL, so
 * `auth.collectExpired()` is how lapsed sessions leave the table.
 *
 * `{ tables }` is what your schema file exports; absent, the tables in the
 * connection's `search_path`. **The optional `socialLinks` and `passkeys` slots
 * are wired only when `tables.socialLinks` and `tables.passkeys` are passed**:
 * an application that uses neither social sign-in nor passkeys exports and
 * migrates no `social_links` or `passkeys` table.
 */
export function createDrizzleStores(
	db: PgDatabase,
	options: DrizzleAdapterOptions<IdentityTable | OptionalTable> = {},
): JanusStores {
	const tables = options.tables ?? defineJanusTables();
	// Only a table the application passed wires the slot: no `{ tables }`, or
	// one without `socialLinks`, needs no `social_links` table and no migration.
	const socialLinks = options.tables?.socialLinks;
	const passkeys = options.tables?.passkeys;
	return {
		users: userStore(db, tables),
		sessions: sessionStore(db, tables),
		tokens: tokenStore(db, tables),
		...(socialLinks === undefined
			? {}
			: { socialLinks: socialLinkStore(db, socialLinks) }),
		...(passkeys === undefined ? {} : { passkeys: passkeyStore(db, passkeys) }),
	};
}
