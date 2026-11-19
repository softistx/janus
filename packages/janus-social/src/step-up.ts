/**
 * The step-up of an OpenID Connect preset: the fixed values `oidcStepUp()`
 * holds the ID token to, the request one flow adds, and the evidence the ID
 * token gives.
 */

import type { SocialStepUpRequest } from '@softistx/janus';
import type { IDToken } from 'oauth4webapi';

/** Clock skew allowed between this server and the provider, in both directions (same as the core's `proveStepUp`). */
const TOLERANCE_MS = 60_000;

/** The longest `acr` the core keeps. */
const MAX_ACR = 256;

/** The most `amr` values the core keeps from an ID token. */
const MAX_AMR = 16;

/** Whether `value` is a list of at most 16 short, non-empty strings. */
function isAmr(value: unknown): value is string[] {
	return (
		Array.isArray(value) &&
		value.length <= MAX_AMR &&
		value.every((v) => typeof v === 'string' && v !== '' && v.length <= 64)
	);
}

/** A fixed step-up: what a preset is configured to require on every sign-in. */
export interface FixedStepUp {
	readonly acrValues?: readonly string[];
	readonly maxAge?: number;
}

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
export function stepUpParams({
	acrValues,
	maxAge,
}: {
	readonly acrValues?: readonly string[] | undefined;
	readonly maxAge?: number | undefined;
}): Record<string, string> {
	const params: Record<string, string> = {};
	if (acrValues !== undefined) params['acr_values'] = acrValues.join(' ');
	if (maxAge !== undefined) params['max_age'] = String(maxAge);
	return params;
}

/**
 * The step-up a request effectively asks for: **both the preset's fixed values
 * and the flow's request must hold**, so the URL sends the `acr_values` they
 * share and the smaller `max_age`. Throws a `TypeError` when the two share no
 * `acr_values`, since no sign-in could satisfy both.
 */
export function combineStepUp(
	fixed: FixedStepUp,
	request: SocialStepUpRequest | null,
): { acrValues: readonly string[] | undefined; maxAge: number | undefined } {
	const asked = request?.acrValues ?? undefined;
	let acrValues: readonly string[] | undefined = fixed.acrValues ?? asked;
	if (fixed.acrValues !== undefined && asked !== undefined) {
		const held = fixed.acrValues;
		acrValues = [...new Set(asked.filter((value) => held.includes(value)))];
		if (acrValues.length === 0) {
			throw new TypeError(
				'step-up: the flow asks for no authentication context class the provider is configured to accept',
			);
		}
	}
	const wanted = request?.maxAge ?? undefined;
	const maxAge =
		fixed.maxAge === undefined || wanted === undefined
			? (fixed.maxAge ?? wanted)
			: Math.min(fixed.maxAge, wanted);
	return { acrValues, maxAge };
}

/**
 * The evidence an ID token gives the core: its `acr` (a non-empty string of at
 * most 256 characters), `auth_time` (a finite number of seconds) and `amr`
 * (at most 16 short strings). A claim
 * that is missing or malformed is left out, and the core refuses the flow
 * that needed it.
 */
export function stepUpClaims(claims: IDToken): {
	acr?: string;
	authTime?: Date;
	amr?: string[];
} {
	const amr = claims['amr'];
	const acr = claims['acr'];
	const time = claims['auth_time'];
	const authTime =
		typeof time === 'number' && Number.isFinite(time)
			? new Date(time * 1000)
			: undefined;
	return {
		...(typeof acr === 'string' && acr !== '' && acr.length <= MAX_ACR
			? { acr }
			: {}),
		...(authTime === undefined || Number.isNaN(authTime.getTime())
			? {}
			: { authTime }),
		...(isAmr(amr) ? { amr: [...amr] } : {}),
	};
}

/**
 * Whether the ID token proves the step-up: its `acr` is one of `acrValues`,
 * and its `auth_time` lies within `[now - maxAge - 60 s, now + 60 s]`
 * (`now` in epoch milliseconds), so `maxAge: 0` means roughly the last minute.
 * A missing claim fails; a request parameter alone proves nothing, since the
 * visitor can edit the URL. **The same rule as `proveStepUp` in
 * `@softistx/janus`** (AGENTS.md, "Deliberate duplications"): change one,
 * change both.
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
		const at = authTime * 1000;
		if (at < now - maxAge * 1000 - TOLERANCE_MS) return false;
		if (at > now + TOLERANCE_MS) return false;
	}
	return true;
}
