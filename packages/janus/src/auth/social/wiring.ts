/** Wiring refusals for `social`: bare `TypeError`s, since only wiring produces one. */

import type { ResolvedConfig } from '../config';
import type { JanusStores } from '../port/types';

/**
 * A user type that configures `social` needs `store.socialLinks`: the slot is
 * optional so an application without social sign-in carries none, and this is
 * where the one that has `social` is told which type needs it.
 */
export function refuseSocialWithoutSlot(
	resolved: ResolvedConfig,
	store: JanusStores,
	where: string,
): void {
	if (store.socialLinks !== undefined) return;
	for (const type of resolved.types.values()) {
		if (type.social !== null) {
			throw new TypeError(
				`${where}: the user type "${type.name}" configures social and store.socialLinks is missing — createMemoryStores() has it; an adapter's stores need its social links table or collection`,
			);
		}
	}
}
