import type { ResolvedConfig } from '../config';
import type { StoreCapabilities } from '../port/types';

/**
 * Refuses a user type with a `phone` over a users store that cannot keep
 * the proof of one: a store that drops `phoneVerifiedAt` would answer every
 * proved number as unproved, and run the first proof again on every code.
 */
export function refusePhoneWithoutProof(
	resolved: ResolvedConfig,
	capabilities: StoreCapabilities,
	where: string,
): void {
	if (capabilities.phoneProof) return;
	for (const type of resolved.types.values()) {
		if (type.phone !== null) {
			throw new TypeError(
				`${where}: the user type "${type.name}" configures phone and store.users does not keep phoneVerifiedAt (store.users.phoneProof is not true) — createMemoryStores() and @softistx/janus-mongo's stores keep it; @softistx/janus-drizzle's need defineJanusTables({ phone: true })`,
			);
		}
	}
}
