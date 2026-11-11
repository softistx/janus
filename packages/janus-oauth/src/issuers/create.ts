import { parseDuration, systemClock } from '@softistx/janus';
import { empty } from '../http/respond';
import type { OAuthStore } from '../store/types';
import { type BuiltIssuer, buildIssuer, checkedKey } from './build';
import { createIssuerCache } from './cache';
import type {
	OAuthIssuerKey,
	OAuthIssuers,
	OAuthIssuersOptions,
	OAuthIssuersWithEndpoints,
} from './types';

/**
 * Several OAuth issuers in one process, one server per tenant, built when a
 * request first needs it and kept in an in-process cache.
 *
 * ```ts
 * const issuers = createOAuthIssuers({
 *   resolve: (request) => tenants.byHost(new URL(request.url).host), // { issuer, version } or null
 *   build: (tenant) => ({ auth, store: stores.for(tenant.id), issuer: tenant.issuer, resources }),
 *   endpoints: { consentUrl: '/consent' },
 * });
 * app.all('/*', (c) => issuers.handle(c.req.raw));
 * ```
 *
 * Wrong options are a `TypeError` at wiring time; a `resolve` or `build`
 * failure rejects the request and its build is not kept. Without `endpoints`
 * there is no `handle`, in the type and at run time.
 */
export function createOAuthIssuers<T extends OAuthIssuerKey>(
	options: OAuthIssuersWithEndpoints<T>,
): OAuthIssuers;
export function createOAuthIssuers<T extends OAuthIssuerKey>(
	options: OAuthIssuersOptions<T>,
): Omit<OAuthIssuers, 'handle'>;
export function createOAuthIssuers<T extends OAuthIssuerKey>(
	options: OAuthIssuersOptions<T>,
): OAuthIssuers | Omit<OAuthIssuers, 'handle'> {
	if (typeof options.resolve !== 'function') {
		throw new TypeError('createOAuthIssuers: resolve must be a function');
	}
	if (typeof options.build !== 'function') {
		throw new TypeError('createOAuthIssuers: build must be a function');
	}
	const max = options.cache?.max ?? 100;
	if (!Number.isInteger(max) || max < 1) {
		throw new TypeError(
			'createOAuthIssuers: cache.max must be a positive integer',
		);
	}
	if (
		typeof options.endpoints === 'object' &&
		(typeof options.endpoints.consentUrl !== 'string' ||
			options.endpoints.consentUrl === '')
	) {
		throw new TypeError(
			'createOAuthIssuers: endpoints.consentUrl must be a path or an absolute URL',
		);
	}
	const idleMs = parseDuration(options.cache?.idle ?? '1h', 'cache.idle');
	const cache = createIssuerCache<Promise<BuiltIssuer>>({
		max,
		idleMs,
		clock: options.clock ?? systemClock,
	});
	const claims = new WeakMap<OAuthStore, string>();

	async function builtFor(request: Request): Promise<BuiltIssuer | null> {
		const found = await options.resolve(request);
		if (found === null) return null;
		const resolved = checkedKey(found);
		const kept = cache.get(resolved.issuer, resolved.version);
		if (kept !== undefined) return kept;
		const pending = buildIssuer(options, claims, resolved);
		cache.set(resolved.issuer, resolved.version, pending);
		pending.catch(() => cache.delete(resolved.issuer, pending));
		return pending;
	}

	const base = {
		async serverFor(request: Request) {
			return (await builtFor(request))?.server ?? null;
		},
		evict: (issuer: string) => cache.delete(issuer),
	};
	if (options.endpoints === undefined) return base;
	return {
		...base,
		async handle(request) {
			const built = await builtFor(request);
			if (built === null) return empty(404);
			const { pathname } = new URL(request.url);
			const route = built
				.endpoints()
				.routes.find((r) => r.method === request.method && r.path === pathname);
			return route === undefined ? empty(404) : route.handler(request);
		},
	};
}
