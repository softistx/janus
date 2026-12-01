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
	 * What one verify at the current hasher's cost takes, in ms: the median of
	 * the recent samples (`recordCost`). With no sample yet, one dummy verify
	 * is timed, shared by concurrent callers and timed again after a failure.
	 * 0 when the clock does not move.
	 */
	currentCost(): Promise<number>;
	/**
	 * Feeds the estimate with the duration of one verify at the current cost.
	 * A non-positive or absurd value is discarded.
	 */
	recordCost(ms: number): void;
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
	const dummy = memoised(() => {
		if (hasher === null) {
			throw new TypeError('janus: no hasher to compare a dummy hash with');
		}
		return hasher.hash(`janus-dummy-${mintId()}`);
	});
	// The last COST_SAMPLES durations of a verify at the current cost, each
	// stamped with the clock. The median, not the mean: one stalled verify or
	// one clock step is an outlier the median ignores. Samples older than
	// COST_MAX_AGE_MS are not counted, so a burst of load (an attacker's
	// concurrent unknown logins) stops skewing the estimate a minute later;
	// when every sample has expired the fastest one stands, never 0: queuing
	// only ever adds time, so a burst cannot raise a minimum.
	const samples: { ms: number; at: number }[] = [];
	const estimate = () => {
		if (samples.length === 0) return 0;
		const now = clock.now().getTime();
		const fresh = samples.filter(
			(sample) => now - sample.at <= COST_MAX_AGE_MS,
		);
		if (fresh.length === 0)
			return Math.min(...samples.map((sample) => sample.ms));
		const sorted = fresh.map((sample) => sample.ms).sort((x, y) => x - y);
		return sorted[Math.floor(sorted.length / 2)] ?? 0;
	};
	const recordCost = (ms: number) => {
		const limit = samples.length === 0 ? MAX_FIRST_SAMPLE_MS : 10 * estimate();
		if (!(ms > 0) || ms > limit) return false;
		samples.push({ ms, at: clock.now().getTime() });
		if (samples.length > COST_SAMPLES) samples.shift();
		return true;
	};
	// The one-off measure, shared by concurrent callers. Not kept once it
	// ends: when its sample was dropped (non-positive or absurd), the next
	// refusal measures again; once a sample exists it is no longer called.
	let measuring: Promise<void> | null = null;
	const measureOnce = (): Promise<void> => {
		measuring ??= (async () => {
			await null;
			try {
				if (hasher === null) {
					throw new TypeError(
						'janus: signIn needs a password hasher to pad a refused sign-in — pass hasher: scryptHasher(), or bunHasher() on Bun',
					);
				}
				const hash = await dummy();
				const start = clock.now().getTime();
				await hasher.verify(`janus-dummy-${mintId()}`, hash);
				recordCost(clock.now().getTime() - start);
			} finally {
				measuring = null;
			}
		})();
		return measuring;
	};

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
		dummyHash: dummy,
		recordCost,
		currentCost: async () => {
			if (samples.length === 0) await measureOnce();
			return estimate();
		},
	};
	return context;
}

const COST_SAMPLES = 9;
/** Older samples are not counted in the estimate. */
const COST_MAX_AGE_MS = 60_000;
/** A first sample above this is a stalled verify or a clock step, not a cost. */
const MAX_FIRST_SAMPLE_MS = 5000;

/**
 * Computes once, on first use. A rejection (or a synchronous throw) is not
 * kept: the next call computes again. Only the call that failed forgets, so a
 * newer computation is never dropped.
 */
function memoised<T>(compute: () => Promise<T>): () => Promise<T> {
	let current: Promise<T> | null = null;
	return () => {
		if (current !== null) return current;
		let done = false;
		let run: Promise<T> | undefined;
		run = (async () => {
			// Past this point `current` is assigned, even for a synchronous throw.
			await null;
			try {
				const value = await compute();
				done = true;
				return value;
			} finally {
				if (!done && current === run) current = null;
			}
		})();
		current = run;
		return run;
	};
}
