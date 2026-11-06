import type { OAuthStore } from '../types';
import { copy, copyOrNull } from './guards';
import type { MemoryState } from './state';

export function clientStore({
	clients,
}: MemoryState): Pick<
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
