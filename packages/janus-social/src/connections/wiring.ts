/** Wiring-time checks of the `oidcConnections` options: a bad one is a `TypeError` naming it, never its value. */

import { checkFetch, checkRedirectUri, checkTimeout } from '../check-options';
import { isObject } from './check';
import type { OidcConnectionsOptions } from './oidc-connections';
import type { OidcConnection } from './types';

const WHERE = 'oidcConnections';

function positive(name: string, value: unknown): void {
	if (value !== undefined && !(Number.isInteger(value) && Number(value) > 0)) {
		throw new TypeError(`${WHERE}: "cache.${name}" must be a positive integer`);
	}
}

/**
 * This connection's redirect URI: the shared one, or what the application's
 * function answers for the record, held to the same rule (`https`, or `http`
 * on a loopback host). A bad answer is a `TypeError` naming the option.
 */
export function redirectUriOf(
	redirectUri: OidcConnectionsOptions['redirectUri'],
	connection: OidcConnection,
): string {
	if (typeof redirectUri === 'string') return redirectUri;
	const answered: unknown = redirectUri(connection);
	checkRedirectUri(WHERE, answered);
	return answered as string;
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
	if (typeof options['redirectUri'] !== 'function') {
		checkRedirectUri(WHERE, options['redirectUri']);
	}
	checkFetch(WHERE, options['fetch']);
	checkTimeout(WHERE, options['timeout']);
	if (
		options['allowUrl'] !== undefined &&
		typeof options['allowUrl'] !== 'function'
	) {
		throw new TypeError(`${WHERE}: "allowUrl" must be a function`);
	}
	if (
		options['resolveHost'] !== undefined &&
		typeof options['resolveHost'] !== 'function'
	) {
		throw new TypeError(`${WHERE}: "resolveHost" must be a function`);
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
