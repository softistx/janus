/** Deleting a client from your own code: the record first, then everything it holds. */

import type { ServerContext } from './options';

/**
 * Removes the client record, then revokes the client's grants and every token
 * it holds (`revokeClientGrants`), exchanged tokens stored under another
 * client's grant included. The order matters: with the record gone first, a
 * token exchange in flight re-reads the client after its insert, finds it
 * deleted and revokes what it stored. The sweep runs even when the record was
 * already gone, so leftovers of an earlier raw delete are closed too.
 *
 * The capability is checked before anything is deleted: a store without
 * `revokeClientGrants` throws a `TypeError` and the client stays.
 */
export async function deleteClient(
	ctx: ServerContext,
	clientId: string,
): Promise<boolean> {
	const revokeClientGrants = ctx.store.revokeClientGrants;
	if (revokeClientGrants === undefined) {
		throw new TypeError('the store has no revokeClientGrants() method');
	}
	const deleted = await ctx.store.deleteClient(clientId);
	await revokeClientGrants.call(ctx.store, clientId, ctx.clock.now());
	return deleted;
}
