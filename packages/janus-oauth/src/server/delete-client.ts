/** Deleting a client from your own code: the record first, then everything it holds. */

import type { OAuthStore } from '../store/types';
import type { ServerContext } from './options';

/**
 * Removes the client record, then revokes the client's grants and every token
 * it holds (`revokeClientGrants`), exchanged tokens stored under another
 * client's grant included. The order matters: with the record gone first, a
 * token exchange in flight re-reads the client after its insert, finds it
 * deleted and revokes what it stored. The sweep runs even when the record was
 * already gone, so leftovers of an earlier raw delete are closed too.
 *
 * It reads only the store and the time, so code that holds a store (an admin
 * service, a migration) calls it without building a server. `now` stamps the
 * revocations (default: the current time).
 *
 * The capability is checked before anything is deleted: a store without
 * `revokeClientGrants` throws a `TypeError` and the client stays.
 */
export async function deleteClient(
	store: OAuthStore,
	clientId: string,
	options: { readonly now?: Date } = {},
): Promise<boolean> {
	const revokeClientGrants = store.revokeClientGrants;
	if (revokeClientGrants === undefined) {
		throw new TypeError('the store has no revokeClientGrants() method');
	}
	const deleted = await store.deleteClient(clientId);
	await revokeClientGrants.call(store, clientId, options.now ?? new Date());
	return deleted;
}

/** The server's `deleteClient`: the standalone one, on the server's clock. */
export function deleteClientOf(
	ctx: ServerContext,
	clientId: string,
): Promise<boolean> {
	return deleteClient(ctx.store, clientId, { now: ctx.clock.now() });
}
