/**
 * Wiring-time checks: a provider built from a bad option is a bare
 * `TypeError`, naming the option and never its value (a secret is in there).
 */

import type { OidcSecurityOptions, ProviderCredentials } from './options';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Throws unless `value` is a non-empty string. */
export function requireText(
	where: string,
	name: string,
	value: unknown,
): asserts value is string {
	if (typeof value !== 'string' || value.trim() === '') {
		throw new TypeError(`${where}: "${name}" must be a non-empty string`);
	}
}

/** Throws unless `value` is an absolute `https` URL. */
export function requireHttps(where: string, name: string, value: unknown): URL {
	requireText(where, name, value);
	const url = parse(value);
	if (url === null || url.protocol !== 'https:') {
		throw new TypeError(`${where}: "${name}" must be an https URL`);
	}
	return url;
}

/** Throws unless `redirectUri` is an `https` URL, or `http` on a loopback host. */
export function checkRedirectUri(where: string, redirectUri: unknown): void {
	requireText(where, 'redirectUri', redirectUri);
	const url = parse(redirectUri);
	const ok =
		url !== null &&
		(url.protocol === 'https:' ||
			(url.protocol === 'http:' && LOOPBACK.has(url.hostname)));
	if (!ok) {
		throw new TypeError(
			`${where}: "redirectUri" must be an https URL (http only on localhost)`,
		);
	}
}

/** Throws unless `fetch` is absent or a function. */
export function checkFetch(where: string, fetch: unknown): void {
	if (fetch !== undefined && typeof fetch !== 'function') {
		throw new TypeError(`${where}: "fetch" must be a function`);
	}
}

/** Throws unless `timeout` is absent or a positive number. */
export function checkTimeout(where: string, timeout: unknown): void {
	if (
		timeout !== undefined &&
		(typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout <= 0)
	) {
		throw new TypeError(`${where}: "timeout" must be a positive number`);
	}
}

/** Throws unless the credentials are text and the redirect URI, `fetch` and `timeout` are what they allow. */
export function checkCredentials(
	where: string,
	options: ProviderCredentials,
): void {
	requireText(where, 'clientId', options.clientId);
	requireText(where, 'clientSecret', options.clientSecret);
	checkRedirectUri(where, options.redirectUri);
	checkFetch(where, options.fetch);
	checkTimeout(where, options.timeout);
}

/** Throws unless `scopes` is an array of non-empty strings without spaces. */
export function checkScopes(where: string, scopes: unknown): string[] {
	if (
		!Array.isArray(scopes) ||
		scopes.some((s) => typeof s !== 'string' || s === '' || /\s/.test(s))
	) {
		throw new TypeError(
			`${where}: "scopes" must be an array of scope names with no spaces`,
		);
	}
	return [...new Set(scopes as string[])];
}

function parse(text: string): URL | null {
	try {
		return new URL(text);
	} catch {
		return null;
	}
}

/** Throws unless `pushedAuthorization` and `dpop` are what the options allow. */
export function checkSecurity(
	where: string,
	options: OidcSecurityOptions,
): void {
	const { pushedAuthorization, dpop } = options;
	if (
		pushedAuthorization !== undefined &&
		pushedAuthorization !== 'auto' &&
		pushedAuthorization !== 'always'
	) {
		throw new TypeError(
			`${where}: "pushedAuthorization" must be 'auto' or 'always'`,
		);
	}
	if (dpop === undefined || dpop === true) return;
	const algorithm = (dpop as { algorithm?: unknown } | null)?.algorithm;
	if (algorithm !== 'ES256' && algorithm !== 'EdDSA') {
		throw new TypeError(
			`${where}: "dpop" must be true or { algorithm: 'ES256' | 'EdDSA' }`,
		);
	}
}
