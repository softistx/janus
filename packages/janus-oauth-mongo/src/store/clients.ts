import type { OAuthStore } from '@softistx/janus-oauth';
import { toClient, toClientDocument } from '../records';
import { run } from '../translate';
import type { StoreContext } from './context';

type ClientMethods = Pick<
	OAuthStore,
	'upsertClient' | 'findClient' | 'deleteClient'
>;

/** The registered clients. */
export function clientStore({ collections }: StoreContext): ClientMethods {
	const { clients } = collections;
	return {
		upsertClient: (client) =>
			run('upsertClient', async () => {
				await clients.replaceOne({ _id: client.id }, toClientDocument(client), {
					upsert: true,
				});
			}),

		findClient: (id) =>
			run('findClient', async () => {
				const found = await clients.findOne({ _id: id });
				return found === null ? null : toClient(found);
			}),

		deleteClient: (id) =>
			run('deleteClient', async () => {
				const result = await clients.deleteOne({ _id: id });
				return result.deletedCount === 1;
			}),
	};
}
