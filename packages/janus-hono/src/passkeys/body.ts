/** Reading the JSON body of a passkey route: never a refusal of its own, the core's answer does. */

import type { Context } from 'hono';

/**
 * The request's JSON object, or `{}` for a body that is missing, is not JSON
 * or is not an object. The core then refuses the absent field with its own
 * code (`TOKEN_UNKNOWN` for a challenge, `PASSKEY_INVALID` for a name), so a
 * malformed request costs the visitor nothing and gets a code, not a 500.
 */
export async function bodyOf(
	c: Context,
): Promise<Readonly<Record<string, unknown>>> {
	const body: unknown = await c.req.json().catch(() => null);
	return typeof body === 'object' && body !== null && !Array.isArray(body)
		? (body as Record<string, unknown>)
		: {};
}

/** A string field, or `''` for anything else: the core refuses an empty challenge. */
export function textOf(body: Readonly<Record<string, unknown>>, key: string) {
	const value = body[key];
	return typeof value === 'string' ? value : '';
}
