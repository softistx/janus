/**
 * A flow's step-up request: what `social.start` / `social.link` accept
 * (`stepUp: { acrValues?, maxAge? }`), its validation, and the canonical text
 * the flow cookie and the binding carry. Nothing here touches a store or a
 * provider.
 *
 * The same checks read the cookie back (`decodeStepUp`), so a request the
 * visitor edited into something `start` would have refused is a malformed
 * cookie, not a flow.
 */

import type { SocialStepUpRequest } from '../config';

const MAX_ACR_VALUES = 10;
const MAX_ACR_LENGTH = 128;
/** Thirty days: a larger `max_age` asks for nothing a session could not give. */
const MAX_AGE_LIMIT = 2_592_000;
/** Visible ASCII: no whitespace (the values are space-joined), no control character. */
const ACR_VALUE = /^[!-~]+$/;
const DIGITS = /^(?:0|[1-9][0-9]{0,6})$/;

/** The reason a value is no `acr_values` list, or `null` when it is one. */
function acrProblem(value: unknown): string | null {
	if (
		!Array.isArray(value) ||
		value.length < 1 ||
		value.length > MAX_ACR_VALUES
	) {
		return `acrValues must be an array of 1 to ${MAX_ACR_VALUES} strings`;
	}
	for (const entry of value as unknown[]) {
		if (
			typeof entry !== 'string' ||
			entry.length > MAX_ACR_LENGTH ||
			!ACR_VALUE.test(entry)
		) {
			return `each acrValues entry must be 1 to ${MAX_ACR_LENGTH} visible ASCII characters, no whitespace`;
		}
	}
	return null;
}

const maxAgeFits = (value: unknown): value is number =>
	typeof value === 'number' &&
	Number.isInteger(value) &&
	value >= 0 &&
	value <= MAX_AGE_LIMIT;

/**
 * The request an option holds, or `null` when there is none. Anything that is
 * not `{ acrValues?: string[], maxAge?: number }` with at least one part is a
 * `TypeError`: a step-up that silently asked for nothing would look like one.
 */
export function parseStepUp(
	input: unknown,
	where: string,
): SocialStepUpRequest | null {
	if (input === undefined) return null;
	const fail = (why: string) => new TypeError(`${where}: stepUp: ${why}`);
	if (typeof input !== 'object' || input === null || Array.isArray(input)) {
		throw fail('must be { acrValues?: string[], maxAge?: number }');
	}
	const given = input as Record<string, unknown>;
	for (const name of Object.keys(given)) {
		if (name !== 'acrValues' && name !== 'maxAge') {
			throw fail(`unknown key "${name}" — acrValues and maxAge only`);
		}
	}
	const { acrValues, maxAge } = given;
	if (acrValues === undefined && maxAge === undefined) {
		throw fail('give acrValues, maxAge or both');
	}
	if (acrValues !== undefined) {
		const problem = acrProblem(acrValues);
		if (problem !== null) throw fail(problem);
	}
	if (maxAge !== undefined && !maxAgeFits(maxAge)) {
		throw fail(
			`maxAge must be an integer number of seconds from 0 to ${MAX_AGE_LIMIT}`,
		);
	}
	return Object.freeze({
		acrValues:
			acrValues === undefined
				? null
				: Object.freeze([...(acrValues as string[])]),
		maxAge: maxAge === undefined ? null : (maxAge as number),
	});
}

/** The request as the two texts the cookie and the binding carry: `''` for a part not asked. */
export function encodeStepUp(request: SocialStepUpRequest): {
	readonly acr: string;
	readonly maxAge: string;
} {
	return {
		acr: request.acrValues === null ? '' : request.acrValues.join(' '),
		maxAge: request.maxAge === null ? '' : String(request.maxAge),
	};
}

/**
 * The request two cookie texts hold, or `null` for anything `encodeStepUp`
 * could not have written (both empty included): the cookie is then malformed.
 */
export function decodeStepUp(
	acr: string,
	maxAge: string,
): SocialStepUpRequest | null {
	if (acr === '' && maxAge === '') return null;
	const listed = acr === '' ? null : acr.split(' ');
	if (listed !== null && acrProblem(listed) !== null) return null;
	const acrValues = listed === null ? null : Object.freeze(listed);
	let seconds: number | null = null;
	if (maxAge !== '') {
		seconds = DIGITS.test(maxAge) ? Number(maxAge) : Number.NaN;
		if (!maxAgeFits(seconds)) return null;
	}
	return Object.freeze({ acrValues, maxAge: seconds });
}
