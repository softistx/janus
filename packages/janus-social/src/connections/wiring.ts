/** Wiring-time checks of the `oidcConnections` options: a bad one is a `TypeError` naming it, never its value. */

import { checkCredentials } from '../check-options';
import type { OidcConnectionsOptions } from './oidc-connections';

const WHERE = 'oidcConnections';

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

function positive(name: string, value: unknown): void {
	if (value !== undefined && !(Number.isInteger(value) && Number(value) > 0)) {
		throw new TypeError(`${WHERE}: "cache.${name}" must be a positive integer`);
	}
}

/** Throws a `TypeError` unless the options can wire a facade. */
export function checkOptions(
	options: unknown,
): asserts options is OidcConnectionsOptions {
	if (!isObject(options)) {
		throw new TypeError(`${WHERE}: the options must be an object`);
	}
	const source = options['source'];
	if (
		!isObject(source) ||
		typeof source['findConnection'] !== 'function' ||
		typeof source['findConnectionByDomain'] !== 'function'
	) {
		throw new TypeError(
			`${WHERE}: "source" must have findConnection and findConnectionByDomain`,
		);
	}
	// The credentials are the connections' own: only the shared options are checked here.
	checkCredentials(WHERE, {
		clientId: 'x',
		clientSecret: 'x',
		redirectUri: options['redirectUri'] as string,
		...(options['fetch'] === undefined
			? {}
			: { fetch: options['fetch'] as never }),
		...(options['timeout'] === undefined
			? {}
			: { timeout: options['timeout'] as number }),
	});
	if (
		options['allowUrl'] !== undefined &&
		typeof options['allowUrl'] !== 'function'
	) {
		throw new TypeError(`${WHERE}: "allowUrl" must be a function`);
	}
	const cache = options['cache'];
	if (cache !== undefined) {
		if (!isObject(cache)) {
			throw new TypeError(`${WHERE}: "cache" must be an object`);
		}
		positive('max', cache['max']);
		positive('idleMs', cache['idleMs']);
	}
	const clock = options['clock'];
	if (
		clock !== undefined &&
		(!isObject(clock) || typeof clock['now'] !== 'function')
	) {
		throw new TypeError(`${WHERE}: "clock" must have a now() method`);
	}
}
