/**
 * What the adapter refuses at compile time: each `@ts-expect-error` is a
 * plausible mistake that must not compile. The calls without one are the
 * correct shapes, which must keep compiling.
 */

import { janus, scryptHasher } from '@softistx/janus';
import { defineModel, permissions } from '@softistx/janus/permissions';
import { connectMongo } from '@softistx/mongo';
import { z } from 'zod';
import {
	createMongoAdapter,
	createMongoInvitations,
	createMongoRelations,
	createMongoStores,
	purgeMongoInvitationsPartition,
	purgeMongoStoresPartition,
	syncMongoAdapter,
	syncMongoInvitations,
	syncMongoRelations,
	syncMongoStores,
} from '../../src/index';

const connection = await connectMongo('mongodb://localhost:27017/app');
const { db } = connection;

// @ts-expect-error 1. a URI: the adapter connects to nothing
createMongoStores('mongodb://localhost:27017/app');
// @ts-expect-error 2. @softistx/mongo's connection: the adapter takes its `db`
createMongoAdapter(connection);
// @ts-expect-error 3. the driver's client: the adapter takes one of its databases
createMongoRelations(connection.client);
// @ts-expect-error 4. the connection again, to the adapter's deployment step
await syncMongoAdapter(connection);
// @ts-expect-error 5. the connection to the relations' deployment step
await syncMongoRelations(connection);
// @ts-expect-error 6. the promise `connectMongo` answers, not awaited
createMongoStores(connectMongo('mongodb://localhost:27017/app'));
// @ts-expect-error 7. a sync option in the wrong case: `dryRun`
await syncMongoStores(db, { dryrun: true });
await syncMongoStores(db, { dryRun: true });
await syncMongoAdapter(db, { dryRun: true });
await syncMongoRelations(db);

const User = z.strictObject({ email: z.email() });
const mongo = createMongoAdapter(db);

export const auth = janus({
	user: User,
	password: { login: 'email' },
	hasher: scryptHasher(),
	...mongo,
});

export const identitiesAlone = janus({
	user: User,
	password: { login: 'email' },
	hasher: scryptHasher(),
	store: createMongoStores(db),
});

export const whole = janus({
	user: User,
	password: { login: 'email' },
	hasher: scryptHasher(),
	// @ts-expect-error 8. the whole adapter as `store`: spread it, or take `mongo.store`
	store: mongo,
});

export const swapped = janus({
	user: User,
	password: { login: 'email' },
	hasher: scryptHasher(),
	// @ts-expect-error 9. the relation store as the identity stores
	store: createMongoRelations(db),
});

const model = defineModel({
	subjects: auth.types,
	types: { record: { related: { owners: ['user'] } } },
});

export const access = permissions({ model, store: mongo.relations });
export const relationsAlone = permissions({
	model,
	store: createMongoRelations(db),
});

// @ts-expect-error 10. the whole adapter as the relation store: take `mongo.relations`
permissions({ model, store: mongo });
// @ts-expect-error 11. the identity stores as the relation store
permissions({ model, store: createMongoStores(db) });

// @ts-expect-error 12. the collection's name instead of the options object
createMongoInvitations(db, 'orgInvites');
// @ts-expect-error 13. the option in the plural: `collections`
await syncMongoInvitations(db, { collections: 'orgInvites' });
createMongoInvitations(db, { collection: 'orgInvites' });
await syncMongoInvitations(db, { collection: 'orgInvites', dryRun: true });

// @ts-expect-error 14. the grace as a bare number instead of the `expiry` object
await syncMongoInvitations(db, { expiry: 7 });
// @ts-expect-error 15. the grace in seconds under a wrong name: `graceDays` is the option
await syncMongoInvitations(db, { expiry: { graceSeconds: 604800 } });
// @ts-expect-error 16. a `keepLapsed` that is a string: it is a boolean
await syncMongoInvitations(db, { expiry: { keepLapsed: 'yes' } });
await syncMongoInvitations(db, {
	expiry: { graceDays: 7, keepAccepted: true },
});

await purgeMongoStoresPartition(db, { partition: 'issuer-a' });
await purgeMongoInvitationsPartition(db, {
	partition: 'issuer-a',
	collection: 'orgInvites',
});
// @ts-expect-error 17. a stores purge without its partition: there is no "purge everything"
await purgeMongoStoresPartition(db, {});
// @ts-expect-error 18. an invitations purge without its partition, only the collection
await purgeMongoInvitationsPartition(db, { collection: 'orgInvites' });
