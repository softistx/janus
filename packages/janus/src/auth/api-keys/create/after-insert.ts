/** What both creations do once their key is inserted: keep it, or revoke it and rethrow. */

import type { Clock } from '../../../time/clock';
import type { ApiKeyStore } from '../../port/types';

/**
 * Settles the checks that follow an insert (the race guard on the count, the
 * creator still standing). A refusal or an outage must leave no standing key
 * nobody holds: the key is revoked, and the failure rethrown. A revoke that
 * fails too is warned of; the token is only answered when the checks pass.
 */
export async function settleInsert<T>(
	keys: ApiKeyStore,
	clock: Clock,
	id: string,
	checks: Promise<T>,
	noun: 'an API key' | 'a service key',
): Promise<T> {
	const [after] = await Promise.allSettled([checks]);
	if (after.status === 'fulfilled') return after.value;
	const [revoked] = await Promise.allSettled([
		keys.revokeApiKey(id, clock.now()),
	]);
	if (revoked.status === 'rejected') {
		process.emitWarning(
			`janus: ${noun} could not be revoked after its creation failed: ${
				revoked.reason instanceof Error
					? revoked.reason.name
					: typeof revoked.reason
			}`,
			{ code: 'JANUS_API_KEY_REVOKE_FAILED' },
		);
	}
	throw after.reason;
}
