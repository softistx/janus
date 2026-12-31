/** The id of a chain: a UUIDv7 that tells when its sign-in was exchanged. */

import { isId, mintedAt } from '@softistx/janus';

/**
 * A new chain id, born at `now`.
 *
 * Not `mintId`: it never goes back in time, so an id minted after the clock
 * stepped back would claim a later birth than its sign-in's, and the birth is
 * compared with the grant's `updatedAt`.
 */
export function mintChainId(now: Date): string {
	const time = now.getTime().toString(16).padStart(12, '0');
	// A v4 from its variant and random bits on: only the time and version change.
	const random = crypto.randomUUID().slice(15);
	return `${time.slice(0, 8)}-${time.slice(8)}-7${random}`;
}

/** When the chain was born; `null` for an id that is not a UUIDv7. */
export function chainBirth(chainId: string): Date | null {
	return isId(chainId) ? mintedAt(chainId) : null;
}
