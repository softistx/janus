import type { OAuthStore } from '../types';
import type { MemoryContext } from './context';
import { copy, copyOrNull } from './records';

export function clientStore({
	clients,
}: MemoryContext): Pick<
	OAuthStore,
	'upsertClient' | 'findClient' | 'deleteClient'
> {
	return {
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
