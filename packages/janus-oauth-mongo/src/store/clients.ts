import type { OAuthStore } from '@softistx/janus-oauth';
import { toClient, toClientDocument } from '../records';
import { run } from '../translate';
import type { StoreContext } from './context';
import { decode, encode, keyOf } from './scope';

type ClientMethods = Pick<
	OAuthStore,
	'upsertClient' | 'findClient' | 'deleteClient'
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

		deleteClient: (id) =>
			run('deleteClient', async () => {
				const result = await clients.deleteOne({ _id: keyOf(partition, id) });
				return result.deletedCount === 1;
			}),
	};
}
