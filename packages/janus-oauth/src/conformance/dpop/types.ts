import type { DPoPReplayCache } from '../../dpop/replay';

/** How the suite makes the cache fail the way its database fails. */
export interface DPoPReplayFaults {
	/** From now until the cache is closed, every `spend` fails as the database would. */
	fail(): Promise<void>;
}

/** One cache, opened for one case. */
export interface OpenedDPoPReplayCache {
	/** Empty: every case spends its own keys. */
	readonly cache: DPoPReplayCache;
	/** The time the cache itself reads: expiries are given relative to it. */
	now(): Date;
	/** Moves the cache's time forward, so a spent key lapses. */
	advance(ms: number): Promise<void>;
	readonly faults?: DPoPReplayFaults;
	/** Called after the case, pass or fail. */
	close?(): Promise<void>;
}

/** Opens a **fresh, empty** cache, once per case. */
export interface DPoPReplayHarness {
	open(): Promise<OpenedDPoPReplayCache>;
}

/** What a case runs against. */
export interface DPoPReplayContext {
	readonly cache: DPoPReplayCache;
	now(): Date;
	advance(ms: number): Promise<void>;
	readonly faults: DPoPReplayFaults | null;
}

/** One conformance case, as data: `run` throws on failure. */
export interface DPoPReplayCase {
	readonly id: string;
	readonly group: 'replay' | 'outage';
	readonly name: string;
	readonly needs?: 'faults';
	run(context: DPoPReplayContext): Promise<void>;
}
