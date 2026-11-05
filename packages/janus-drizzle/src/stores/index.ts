import type { PgDatabase } from '@softistx/drizzle/pg';
import type { JanusStores } from '@softistx/janus';
import { type DrizzleAdapterOptions, defineJanusTables } from '../tables';
import type { IdentityTable } from './identity-tables';
import { sessionStore } from './sessions';
import { socialLinkStore } from './social-links';
import { tokenStore } from './tokens';
import { userStore } from './users';

/**
 * The stores `janus()` takes — three, and the optional `socialLinks` — over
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
 * connection's `search_path`. **The optional `socialLinks` slot is wired only
 * when `tables.socialLinks` is passed**: an application that does not use
 * social sign-in exports and migrates no `social_links` table.
 */
export function createDrizzleStores(
	db: PgDatabase,
	options: DrizzleAdapterOptions<IdentityTable | 'socialLinks'> = {},
): JanusStores {
	const tables = options.tables ?? defineJanusTables();
	// Only a table the application passed wires the slot: no `{ tables }`, or
	// one without `socialLinks`, needs no `social_links` table and no migration.
	const socialLinks = options.tables?.socialLinks;
	return {
		users: userStore(db, tables),
		sessions: sessionStore(db, tables),
		tokens: tokenStore(db, tables),
		...(socialLinks === undefined
			? {}
			: { socialLinks: socialLinkStore(db, socialLinks) }),
	};
}
