import { oauthClientCountSource } from '../count';
import { oauthPageLimit, pageAfter } from '../page';
import type { OAuthStore } from '../types';
import type { MemoryContext } from './context';
import { copy, copyOrNull } from './records';

export function clientStore({
	clients,
}: MemoryContext): Required<
	Pick<
		OAuthStore,
		| 'upsertClient'
		| 'findClient'
		| 'deleteClient'
		| 'listClients'
		| 'countClients'
	>
> {
	return {
		async listClients(options) {
			const limit = oauthPageLimit(options);
			const sorted = [...clients.values()].sort((a, b) =>
				a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
			);
			const page = pageAfter(sorted, (one) => one.id, limit, options?.cursor);
			return { ...page, items: page.items.map(copy) };
		},
		async countClients(options) {
			const source = oauthClientCountSource(options);
			if (source === undefined) return clients.size;
			let count = 0;
			for (const client of clients.values()) {
				if (client.source === source) count += 1;
			}
			return count;
		},
		async upsertClient(client) {
			clients.set(client.id, copy(client));
		},
		async findClient(id) {
			return copyOrNull(clients.get(id));
		},
		async deleteClient(id) {
			return clients.delete(id);
		},
	};
}
