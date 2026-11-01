/**
 * `collectExpired()`: the lapsed sessions, the lapsed one-time tokens and — with
 * `janus({ apiKeys })` — the lapsed API keys, from whichever of the stores
 * implements its collector.
 */

import { UnsupportedError } from '../../errors/janus-error';
import type { Context } from '../context';

/**
 * Deletes what has lapsed at `clock.now()` and answers how many in all.
 *
 * Sessions first, then tokens, then API keys, one after the other: every
 * deletion is idempotent, so a failure after an earlier one went leaves a call
 * that can simply be repeated. `UNSUPPORTED` only when no store has a collector.
 */
export async function collectExpired(context: Context): Promise<number> {
	const { store, clock, capabilities } = context;
	const sessions = capabilities.collectExpired
		? store.sessions.deleteExpiredSessions
		: undefined;
	const tokens = capabilities.collectExpiredTokens
		? store.tokens.deleteExpiredTokens
		: undefined;

	const apiKeys = context.apiKeys?.deleteExpiredApiKeys?.bind(context.apiKeys);

	if (sessions === undefined && tokens === undefined && apiKeys === undefined) {
		throw new UnsupportedError(
			'collectExpired: store.sessions does not implement deleteExpiredSessions, nor store.tokens deleteExpiredTokens — their stores expire records on their own, or implement the methods',
			{ slot: 'sessions', operation: 'deleteExpiredSessions' },
		);
	}

	const before = clock.now();
	const collected = sessions === undefined ? 0 : await sessions(before);
	const collectedTokens = tokens === undefined ? 0 : await tokens(before);
	const collectedKeys = apiKeys === undefined ? 0 : await apiKeys(before);
	return collected + collectedTokens + collectedKeys;
}
