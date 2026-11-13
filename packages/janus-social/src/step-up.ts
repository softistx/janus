/** The fixed step-up `oidcStepUp()` asks for and holds the ID token to. */

import type { IDToken } from 'oauth4webapi';

/** Seconds an `auth_time` may be ahead of the server's clock. */
const FUTURE_TOLERANCE = 60;

/** Throws unless `acrValues` is a non-empty array of tokens with no spaces, and `maxAge` a non-negative integer. */
export function checkStepUp(
	where: string,
	acrValues: unknown,
	maxAge: unknown,
): void {
	if (
		acrValues !== undefined &&
		(!Array.isArray(acrValues) ||
			acrValues.length === 0 ||
			acrValues.some((v) => typeof v !== 'string' || v === '' || /\s/.test(v)))
	) {
		throw new TypeError(
			`${where}: "acrValues" must be a non-empty array of values with no spaces`,
		);
	}
	if (
		maxAge !== undefined &&
		(typeof maxAge !== 'number' || !Number.isInteger(maxAge) || maxAge < 0)
	) {
		throw new TypeError(
			`${where}: "maxAge" must be a non-negative integer (seconds)`,
		);
	}
}

/** The `acr_values` and `max_age` request parameters. */
export function stepUpParams(
	acrValues: readonly string[] | undefined,
	maxAge: number | undefined,
): Record<string, string> {
	const params: Record<string, string> = {};
	if (acrValues !== undefined) params['acr_values'] = acrValues.join(' ');
	if (maxAge !== undefined) params['max_age'] = String(maxAge);
	return params;
}

/**
 * Whether the ID token proves the step-up: its `acr` is one of `acrValues`,
 * and its `auth_time` is a number no older than `maxAge` whole seconds before `now`
 * and no more than 60 s ahead of it
 * (epoch milliseconds). A missing claim fails; a request parameter alone
 * proves nothing, since the visitor can edit the URL.
 */
export function holdsStepUp(
	claims: IDToken,
	acrValues: readonly string[] | undefined,
	maxAge: number | undefined,
	now: number,
): boolean {
	if (acrValues !== undefined) {
		const acr = claims['acr'];
		if (typeof acr !== 'string' || !acrValues.includes(acr)) return false;
	}
	if (maxAge !== undefined) {
		const authTime = claims['auth_time'];
		if (typeof authTime !== 'number' || !Number.isFinite(authTime)) {
			return false;
		}
		const seconds = Math.floor(now / 1000);
		if (seconds - authTime > maxAge) return false;
		if (authTime > seconds + FUTURE_TOLERANCE) return false;
	}
	return true;
}
