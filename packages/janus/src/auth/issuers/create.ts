import { systemClock } from '../../time/clock';
import { parseDuration } from '../../time/duration';
import { createIssuerCache } from './cache';
import type {
	JanusIssuerKey,
	JanusIssuers,
	JanusIssuersOptions,
} from './types';

/**
 * Several issuers (tenants) in one process, one `janus()` instance each, built
 * when a request first needs it and kept in a bounded in-process cache.
 *
 * ```ts
 * const issuers = createJanusIssuers({
 *   resolve: (request) => tenants.byHost(new URL(request.url).host), // { issuer, version } or null
 *   build: (tenant) => janus({ user, store: stores.for(tenant.issuer), hasher }),
 * });
 * const auth = await issuers.forRequest(request); // null: no such issuer
 * ```
 *
 * Wrong options are a `TypeError` at wiring time; a `resolve` or `build`
 * failure rejects the request and its build is not kept.
 */
export function createJanusIssuers<T extends JanusIssuerKey, A>(
	options: JanusIssuersOptions<T, A>,
): JanusIssuers<A> {
	if (typeof options.resolve !== 'function') {
		throw new TypeError('createJanusIssuers: resolve must be a function');
	}
	if (typeof options.build !== 'function') {
		throw new TypeError('createJanusIssuers: build must be a function');
	}
	const max = options.cache?.max ?? 100;
	if (!Number.isInteger(max) || max < 1) {
		throw new TypeError(
			'createJanusIssuers: cache.max must be a positive integer',
		);
	}
	const cache = createIssuerCache<Promise<A>>({
		max,
		idleMs: parseDuration(options.cache?.idle ?? '1h', 'cache.idle'),
		clock: options.clock ?? systemClock,
	});

	return {
		async forRequest(request) {
			const resolved = await options.resolve(request);
			if (resolved === null) return null;
			if (
				typeof resolved !== 'object' ||
				typeof resolved.issuer !== 'string' ||
				resolved.issuer === '' ||
				typeof resolved.version !== 'string'
			) {
				throw new TypeError(
					'createJanusIssuers: resolve must answer null or { issuer, version } with two strings',
				);
			}
			const kept = cache.get(resolved.issuer, resolved.version);
			if (kept !== undefined) return kept;
			// `Promise.resolve().then` so a `build` that throws synchronously rejects too.
			const pending = Promise.resolve().then(() => options.build(resolved));
			cache.set(resolved.issuer, resolved.version, pending);
			pending.catch(() => cache.delete(resolved.issuer, pending));
			return pending;
		},
		evict: (issuer) => cache.delete(issuer),
	};
}
