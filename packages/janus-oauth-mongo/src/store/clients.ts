import {
	type OAuthStore,
	oauthClientCountSource,
	oauthPageLimit,
} from '@softistx/janus-oauth';
import { toClient, toClientDocument } from '../records';
import { run } from '../translate';
import type { StoreContext } from './context';
import { decode, encode, keyOf, where } from './scope';

type ClientMethods = Required<
	Pick<
		OAuthStore,
		| 'upsertClient'
		| 'findClient'
		| 'deleteClient'
		| 'listClients'
		| 'countClients'
	>
>;

/** The registered clients. */
export function clientStore({
	collections,
	partition,
}: StoreContext): ClientMethods {
	const { clients } = collections;
	return {
		upsertClient: (client) =>
			run('upsertClient', async () => {
				await clients.replaceOne(
					{ _id: keyOf(partition, client.id) },
					encode(partition, toClientDocument(client)),
					{ upsert: true },
				);
			}),

		findClient: (id) =>
			run('findClient', async () => {
				const found = await clients.findOne({ _id: keyOf(partition, id) });
				return found === null ? null : toClient(decode(partition, found));
			}),

		listClients: (options) =>
			run('listClients', async () => {
				const limit = oauthPageLimit(options);
				const cursor = options?.cursor;
				const found = await clients
					.find({
						...where(partition),
						...(cursor === undefined
							? {}
							: { _id: { $gt: keyOf(partition, cursor) } }),
					})
					.sort({ _id: 1 })
					.limit(limit + 1)
					.toArray();
				const page = found
					.slice(0, limit)
					.map((document) => toClient(decode(partition, document)));
				const last = page.at(-1);
				return {
					items: page,
					nextCursor: found.length > limit && last ? last.id : null,
				};
			}),

		// The source is checked before `run`, so a wrong one is the caller's `TypeError`, not a `StoreFailure`.
		countClients: async (options) => {
			const source = oauthClientCountSource(options);
			return run('countClients', () =>
				clients.countDocuments({
					...where(partition),
					...(source === undefined ? {} : { source }),
				}),
			);
		},

		deleteClient: (id) =>
			run('deleteClient', async () => {
				const result = await clients.deleteOne({ _id: keyOf(partition, id) });
				return result.deletedCount === 1;
			}),
	};
}
