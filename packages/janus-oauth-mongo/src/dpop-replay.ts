import { type Clock, systemClock } from '@softistx/janus';
import type { DPoPReplayCache } from '@softistx/janus-oauth';
import { type DocumentOf, getCollection } from '@softistx/mongo';
import type { Collection, Db } from 'mongodb';
import { oauthDpopReplay } from './dpop-replay-collection';
import { isDuplicateKey, run } from './translate';

/** What `createMongoDPoPReplayCache` takes. */
export interface MongoDPoPReplayCacheOptions {
	/** The time a spent key is compared with. Default: the system clock. Specs pass a fixed one. */
	readonly clock?: Clock;
}

/**
 * The `DPoPReplayCache` of `@softistx/janus-oauth` over one MongoDB database,
 * in the `oauthDpopReplay` collection that `syncMongoOAuth` creates.
 *
 * ```ts
 * const replay = createMongoDPoPReplayCache(db);
 * const oauth = createOAuthServer({ auth, store, dpop: { replay }, ... });
 * ```
 *
 * `spend` is **one atomic upsert**: it matches the key only when its stored
 * `expiresAt` has passed, and otherwise tries to insert it. A key never
 * spent, or lapsed, is written and answers `true`; a held key hits the unique
 * `_id` and answers `false`, so of several simultaneous spends exactly one
 * wins. A lapsed document the TTL monitor has not yet dropped counts as
 * unused. Any other error is a `StoreFailure`: never `true` and never `false`
 * for an outage.
 */
export function createMongoDPoPReplayCache(
	db: Db,
	options: MongoDPoPReplayCacheOptions = {},
): DPoPReplayCache {
	if (typeof db?.collection !== 'function') {
		throw new TypeError(
			`createMongoDPoPReplayCache: pass the Db your app opened with @softistx/mongo (got ${db === null ? 'null' : typeof db})`,
		);
	}
	const clock = options.clock ?? systemClock;
	const keys = db.collection(
		getCollection(db, oauthDpopReplay).raw.collectionName,
		{ readPreference: 'primary' },
	) as Collection<DocumentOf<typeof oauthDpopReplay>>;
	return {
		spend: (key, expiresAt) =>
			run(
				'spend',
				async () => {
					try {
						await keys.updateOne(
							{ _id: key, expiresAt: { $lte: clock.now() } },
							{ $set: { expiresAt } },
							{ upsert: true },
						);
						return true;
					} catch (error) {
						if (isDuplicateKey(error)) return false;
						throw error;
					}
				},
				'dpopReplay',
			),
	};
}
