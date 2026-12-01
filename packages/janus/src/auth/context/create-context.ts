/**
 * What every operation of the core is handed: the resolved configuration, the
 * guarded stores, the clock, the hashers and the events listener.
 */

import { mintId } from '../../ids/id';
import type { RelationStore } from '../../permissions/port/types';
import type { Clock } from '../../time/clock';
import type { PasswordHasher, ResolvedConfig } from '../config';
import type { UserEventListener } from '../events';
import type {
	ApiKeyStore,
	InvitationStore,
	JanusStores,
	StoreCapabilities,
} from '../port/types';

export interface Context {
	readonly config: ResolvedConfig;
	/** Already guarded, by `src/stores/guard.ts`. */
	readonly store: JanusStores;
	/** Already guarded. `null` when no relation store is wired. */
	readonly relations: RelationStore | null;
	readonly capabilities: StoreCapabilities;
	readonly clock: Clock;
	readonly hasher: PasswordHasher | null;
	/** The hasher first, then every verifier: whoever claims a prefix verifies it. */
	readonly verifiers: readonly PasswordHasher[];
	/** Hashed once, lazily: what a missing user's password is compared against. */
	dummyHash(): Promise<string>;
	/**
	 * What one verify at the current hasher's cost takes, in ms: measured once
	 * on the clock, memoised, measured again after a failed measure.
	 */
	currentCost(): Promise<number>;
	/** What `janus({ events })` was given, or `null`. */
	readonly events: UserEventListener | null;
	/** Already guarded. `null` without `janus({ apiKeys })`. */
	readonly apiKeys: ApiKeyStore | null;
	/** Already guarded. `null` without `janus({ invitations })`. */
	readonly invitations: InvitationStore | null;
}

export function createContext(
	config: ResolvedConfig,
	store: JanusStores,
	relations: RelationStore | null,
	capabilities: StoreCapabilities,
	clock: Clock,
	hasher: PasswordHasher | null,
	verifiers: readonly PasswordHasher[],
	events: UserEventListener | null = null,
	apiKeys: ApiKeyStore | null = null,
	invitations: InvitationStore | null = null,
): Context {
	let dummy: Promise<string> | null = null;
	let cost: Promise<number> | null = null;

	const context: Context = {
		config,
		store,
		relations,
		capabilities,
		clock,
		hasher,
		verifiers,
		events,
		apiKeys,
		invitations,
		dummyHash: () => {
			if (hasher === null) {
				throw new TypeError('janus: no hasher to compare a dummy hash with');
			}
			dummy ??= hasher.hash(`janus-dummy-${mintId()}`);
			return dummy;
		},
		currentCost: () => {
			if (hasher === null) {
				throw new TypeError('janus: no hasher to measure a verify with');
			}
			cost ??= measureCost(context, hasher, clock, () => {
				cost = null;
			});
			return cost;
		},
	};
	return context;
}

/** One verify at the hasher's cost, in ms; `forget` runs when it fails. */
async function measureCost(
	context: Context,
	hasher: PasswordHasher,
	clock: Clock,
	forget: () => void,
): Promise<number> {
	let measured = false;
	try {
		const hash = await context.dummyHash();
		const start = clock.now().getTime();
		await hasher.verify(`janus-dummy-${mintId()}`, hash);
		measured = true;
		return clock.now().getTime() - start;
	} finally {
		if (!measured) forget();
	}
}
