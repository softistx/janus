import { equal, ok } from '../../assert';
import { at, clientOf } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'clients';

export const clientRecordCases: readonly OAuthStoreCase[] = [
	{
		id: 'clients.roundTrip',
		group,
		name: 'answers a client as written: strings exactly, redirect URIs in order, dates to the millisecond',
		async run({ store }) {
			const client = clientOf({
				source: 'metadata',
				expiresAt: at(86_400_000),
			});
			await store.upsertClient(client);
			const found = await store.findClient(client.id);
			equal(found, client, 'findClient answers the client as written');
			ok(
				found?.createdAt instanceof Date && found.expiresAt instanceof Date,
				'findClient: createdAt and expiresAt are Dates, not strings or numbers',
			);
		},
	},
	{
		id: 'clients.absent',
		group,
		name: 'answers null for a client that does not exist',
		async run({ store }) {
			equal(await store.findClient('nobody'), null, 'findClient of a stranger');
		},
	},
	{
		id: 'clients.upsertReplaces',
		group,
		name: 'replaces the client with the same id, whole',
		async run({ store }) {
			await store.upsertClient(clientOf());
			const next = clientOf({
				name: 'Renamed',
				redirectUris: ['https://app.example.com/other'],
			});
			await store.upsertClient(next);
			equal(await store.findClient(next.id), next, 'upsertClient replaces');
		},
	},
	{
		id: 'clients.delete',
		group,
		name: 'deletes a client and answers true, then false',
		async run({ store }) {
			await store.upsertClient(clientOf());
			equal(await store.deleteClient('client-1'), true, 'first deleteClient');
			equal(await store.findClient('client-1'), null, 'findClient after');
			equal(await store.deleteClient('client-1'), false, 'second deleteClient');
		},
	},
	{
		id: 'clients.isolated',
		group,
		name: 'keeps clients apart by id',
		async run({ store }) {
			await store.upsertClient(clientOf({ id: 'a', name: 'A' }));
			await store.upsertClient(clientOf({ id: 'b', name: 'B' }));
			equal((await store.findClient('a'))?.name, 'A', 'client a');
			equal((await store.findClient('b'))?.name, 'B', 'client b');
		},
	},
];
