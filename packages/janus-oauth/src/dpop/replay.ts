/** The replay cache of DPoP proofs (RFC 9449 §11.1): a `jti` is spent once. */

import { createHash } from 'node:crypto';
import { type Clock, systemClock } from '@softistx/janus';

/**
 * Remembers the proofs already used, so a proof captured in transit cannot be
 * sent again within its lifetime. A port apart from `OAuthStore`: a deployment
 * may keep it in memory (one instance), in MongoDB or in a shared cache.
 */
export interface DPoPReplayCache {
	/**
	 * Spends `key` until `expiresAt`. `true` when it was not spent (this is the
	 * first use), `false` when it was already spent and has not lapsed. An
	 * outage throws `StoreFailure`: never `true` (that would accept a replay)
	 * and never `false` (that would refuse a good proof).
	 */
	spend(key: string, expiresAt: Date): Promise<boolean>;
}

/** The key a proof is spent under: `base64url(sha256(jkt:jti))`, a fixed size whatever the `jti`. */
export function replayKey(jkt: string, jti: string): string {
	return createHash('sha256').update(`${jkt}:${jti}`).digest('base64url');
}

/** Lapsed keys are swept once per this many spends. */
const SWEEP_EVERY = 256;

/**
 * The reference cache, in memory: right for a single instance and for specs.
 * A lapsed key can be spent again. Several instances behind a load balancer
 * need a shared cache, or each would accept the proof once.
 */
export function createMemoryDPoPReplayCache(
	clock: Clock = systemClock,
): DPoPReplayCache {
	const spent = new Map<string, number>();
	let calls = 0;
	return {
		async spend(key, expiresAt) {
			const now = clock.now().getTime();
			if (++calls % SWEEP_EVERY === 0) {
				for (const [stored, until] of spent) {
					if (until <= now) spent.delete(stored);
				}
			}
			const until = spent.get(key);
			if (until !== undefined && until > now) return false;
			spent.set(key, expiresAt.getTime());
			return true;
		},
	};
}
