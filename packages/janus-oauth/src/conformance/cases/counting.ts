import { equal, ok, rejects } from '../assert';
import { at, clientOf } from '../fixtures';
import type { OAuthStoreCase } from '../types';

/**
 * The optional counting capability (`countClients`): a store that does not
 * implement it passes this case untried; one that does must keep its rules.
 */
export const countingCases: readonly OAuthStoreCase[] = [
	{
		id: 'clients.count',
		group: 'clients',
		name: 'counts its clients, all of them or those of one source, lapsed ones included, and follows writes and deletes',
		async run({ store }) {
			if (store.countClients === undefined) return;
			equal(await store.countClients(), 0, 'an empty store');
			equal(
				await store.countClients({ source: 'registered' }),
				0,
				'an empty store, by source',
			);
			for (const id of ['c', 'a', 'b']) {
				await store.upsertClient(clientOf({ id }));
			}
			await store.upsertClient(
				clientOf({
					id: 'https://client.example.com/metadata.json',
					source: 'metadata',
					expiresAt: at(-1),
				}),
			);
			equal(await store.countClients(), 4, 'every client');
			equal(await store.countClients({}), 4, 'no source is every client');
			equal(
				await store.countClients({ source: 'registered' }),
				3,
				'the registered ones',
			);
			equal(
				await store.countClients({ source: 'metadata' }),
				1,
				'the metadata ones, a lapsed one included while it is stored',
			);
			await store.upsertClient(clientOf({ id: 'a', name: 'Renamed' }));
			equal(
				await store.countClients({ source: 'registered' }),
				3,
				'a second write of one client counts once',
			);
			await store.deleteClient('b');
			equal(await store.countClients(), 3, 'a deleted client is not counted');
			const refusal = await rejects(
				store.countClients({ source: 'imported' as never }),
				'a source that is no client source is refused',
			);
			ok(
				refusal instanceof TypeError,
				"the refusal of a wrong source is a TypeError, the caller's mistake, not a store failure",
			);
		},
	},
];
