/**
 * Reading the `authorization_details` parameter (RFC 9396 §2): a JSON array of
 * objects, within fixed limits, with no key written twice. The structure only:
 * which types exist, and what each holds, is `validate`'s.
 */

import type { OAuthError } from '../errors';
import { uniqueDetails } from './canonical';
import type { OAuthAuthorizationDetail } from './types';

/** The longest parameter `/authorize` takes: it travels in a URL. */
export const MAX_DETAILS_AUTHORIZE_BYTES = 4096;
/** The longest parameter `/par`, the device endpoint and `/token` take. */
export const MAX_DETAILS_BYTES = 8192;
/** The most details one request holds. */
export const MAX_DETAILS = 16;
/** The deepest nesting of arrays and objects the parameter holds. */
export const MAX_DETAILS_DEPTH = 8;
/** The longest detail `type`. */
export const MAX_TYPE_LENGTH = 64;

const utf8 = new TextEncoder();

/**
 * What the text breaks that `JSON.parse` forgives: a nesting past the limit
 * or an object that writes a key twice (`JSON.parse` keeps the last, another
 * parser may keep the first). The text is scanned before it is parsed, and
 * malformed text is left for `JSON.parse` to refuse.
 */
function scanProblem(text: string): 'depth' | 'duplicate' | null {
	const frames: { keys: Set<string> | null; expectKey: boolean }[] = [];
	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		if (char === '{' || char === '[') {
			frames.push({
				keys: char === '{' ? new Set() : null,
				expectKey: char === '{',
			});
			if (frames.length > MAX_DETAILS_DEPTH) return 'depth';
		} else if (char === '}' || char === ']') {
			frames.pop();
		} else if (char === ',') {
			const top = frames.at(-1);
			if (top?.keys) top.expectKey = true;
		} else if (char === ':') {
			const top = frames.at(-1);
			if (top) top.expectKey = false;
		} else if (char === '"') {
			let end = i + 1;
			while (end < text.length && text[end] !== '"') {
				end += text[end] === '\\' ? 2 : 1;
			}
			const top = frames.at(-1);
			if (top?.keys && top.expectKey) {
				let key: string;
				try {
					key = JSON.parse(text.slice(i, end + 1)) as string;
				} catch {
					return null;
				}
				if (top.keys.has(key)) return 'duplicate';
				top.keys.add(key);
			}
			i = end;
		}
	}
	return null;
}

/**
 * The details a raw `authorization_details` parameter holds, repeats removed
 * (compared canonically) and in the request's own order.
 *
 * `refuse` builds the `invalid_authorization_details` error; its descriptions
 * report a shape, never a value. `maxBytes` is
 * `MAX_DETAILS_AUTHORIZE_BYTES` at `/authorize`, else `MAX_DETAILS_BYTES`.
 */
export function parseAuthorizationDetails(
	raw: string,
	maxBytes: number,
	refuse: (description: string) => OAuthError,
): OAuthAuthorizationDetail[] {
	// Every UTF-16 unit takes at least one UTF-8 byte, so a text longer than
	// `maxBytes` units is too long without encoding it.
	if (raw.length > maxBytes || utf8.encode(raw).length > maxBytes) {
		throw refuse(`authorization_details is longer than ${maxBytes} bytes`);
	}
	const problem = scanProblem(raw);
	if (problem === 'depth') {
		throw refuse(
			`authorization_details is nested deeper than ${MAX_DETAILS_DEPTH} levels`,
		);
	}
	if (problem === 'duplicate') {
		throw refuse('authorization_details writes a key twice in one object');
	}
	let parsed: unknown;
	let unsafeNumber = false;
	try {
		parsed = JSON.parse(raw, (_key, value: unknown) => {
			if (
				typeof value === 'number' &&
				(!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
			) {
				unsafeNumber = true;
			}
			return value;
		});
	} catch {
		throw refuse('authorization_details is not valid JSON');
	}
	if (unsafeNumber) {
		throw refuse('authorization_details holds a number outside the safe range');
	}
	if (!Array.isArray(parsed) || parsed.length === 0) {
		throw refuse('authorization_details must be a non-empty JSON array');
	}
	if (parsed.length > MAX_DETAILS) {
		throw refuse(
			`authorization_details holds more than ${MAX_DETAILS} details`,
		);
	}
	for (const [index, item] of parsed.entries()) {
		if (typeof item !== 'object' || item === null || Array.isArray(item)) {
			throw refuse(`authorization_details[${index}] must be a JSON object`);
		}
		const type = (item as { readonly type?: unknown }).type;
		if (
			typeof type !== 'string' ||
			type.length === 0 ||
			type.length > MAX_TYPE_LENGTH
		) {
			throw refuse(
				`authorization_details[${index}].type must be a string of 1 to ${MAX_TYPE_LENGTH} characters`,
			);
		}
	}
	return uniqueDetails(parsed as OAuthAuthorizationDetail[]);
}
