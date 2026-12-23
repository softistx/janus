/**
 * The OpenID Connect authentication request parameters `/authorize` and
 * `/par` keep on the pending request (OpenID Connect Core §3.1.2.1):
 * `acr_values`, `max_age`, `prompt` and `login_hint`. The server keeps and
 * exposes them; the application decides what proof to demand. Its one refusal:
 * `approve` with `authTime: null` on a request that sent `max_age`.
 */

import { MAX_PARAM } from './authorize-params';
import type { Fail } from './errors';
import { type OAuthParams, param } from './params';

/** The `prompt` values of OpenID Connect Core §3.1.2.1. */
export const PROMPT_VALUES = [
	'none',
	'login',
	'consent',
	'select_account',
] as const;

/** One value of `prompt`. */
export type OAuthPrompt = (typeof PROMPT_VALUES)[number];

/** What a request asked, each member present only when the request sent it. */
export interface AuthenticationHints {
	readonly acrValues?: readonly string[];
	readonly maxAge?: number;
	readonly prompt?: readonly OAuthPrompt[];
	readonly loginHint?: string;
}

const MAX_MAX_AGE = 2_147_483_647;

const tooLong = (name: string, fail: Fail) =>
	fail('invalid_request')(`${name} is longer than ${MAX_PARAM} characters`);

/**
 * Reads and validates the four parameters. `max_age` is a non-negative
 * integer of seconds; `prompt` is a space-delimited list of known values, and
 * `none` stands alone; `acr_values` is a space-delimited list, kept in order
 * without repeats. A refusal is `invalid_request`, built by `fail`.
 */
export function checkAuthenticationHints(
	params: OAuthParams,
	fail: Fail,
): AuthenticationHints {
	const invalid = fail('invalid_request');

	const acr = param(params, 'acr_values', invalid);
	if (acr !== undefined && acr.length > MAX_PARAM) {
		throw tooLong('acr_values', fail);
	}
	const acrValues = [
		...new Set((acr ?? '').split(' ').filter((one) => one !== '')),
	];

	const age = param(params, 'max_age', invalid);
	let maxAge: number | undefined;
	if (age !== undefined) {
		maxAge = /^\d{1,10}$/.test(age) ? Number(age) : Number.NaN;
		// GraphQL's `Int` is 32 bits: a larger `max_age` is no real freshness bound.
		if (!(maxAge <= MAX_MAX_AGE)) {
			throw invalid(
				`max_age must be a non-negative integer of seconds, at most ${MAX_MAX_AGE}`,
			);
		}
	}

	const promptParam = param(params, 'prompt', invalid);
	let prompt: OAuthPrompt[] = [];
	if (promptParam !== undefined) {
		const asked = promptParam.split(' ').filter((one) => one !== '');
		const known = new Set<string>(PROMPT_VALUES);
		if (asked.some((one) => !known.has(one))) {
			throw invalid(`prompt must be a list of ${PROMPT_VALUES.join(', ')}`);
		}
		prompt = [...new Set(asked)] as OAuthPrompt[];
		if (prompt.includes('none') && prompt.length > 1) {
			throw invalid('prompt none must not be combined with another value');
		}
	}

	const loginHint = param(params, 'login_hint', invalid);
	if (loginHint !== undefined && loginHint.length > MAX_PARAM) {
		throw tooLong('login_hint', fail);
	}

	return {
		...(acrValues.length === 0 ? {} : { acrValues }),
		...(maxAge === undefined ? {} : { maxAge }),
		...(prompt.length === 0 ? {} : { prompt }),
		...(loginHint === undefined ? {} : { loginHint }),
	};
}
