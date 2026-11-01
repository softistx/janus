/**
 * The shape of an API key's token: `${prefix}${id}_${secret}`, where `id` is
 * the key's UUIDv7 without its hyphens (32 hex characters) and `secret` is 32
 * random bytes, base64url (43 characters).
 *
 * The id is in the token so a request finds its key with one read, by id; the
 * secret is then compared with the hash the store holds.
 */

import { isId } from '../../ids/id';
import type { ApiKeyId } from '../port/types';

const HEX_ID = /^[0-9a-f]{32}$/;
const SECRET = /^[A-Za-z0-9_-]{43}$/;
/** How many hex characters of the id a hint shows. */
const HINT_LENGTH = 6;

/** The token for a key: shown to the user once. */
export function apiKeyToken(
	prefix: string,
	id: ApiKeyId,
	secret: string,
): string {
	return `${prefix}${id.replaceAll('-', '')}_${secret}`;
}

/**
 * The id and the secret a token holds, or `null` when it is not shaped like
 * one of this instance's keys: another prefix, a wrong length, or characters
 * a token never has. A shape check only — it reads no store.
 */
export function parseApiKeyToken(
	prefix: string,
	token: string,
): { readonly id: ApiKeyId; readonly secret: string } | null {
	if (typeof token !== 'string' || !token.startsWith(prefix)) return null;
	const rest = token.slice(prefix.length);
	const separator = rest.indexOf('_');
	if (separator !== 32) return null;

	const hex = rest.slice(0, 32);
	const secret = rest.slice(33);
	if (!HEX_ID.test(hex) || !SECRET.test(secret)) return null;

	const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
	return isId(id) ? { id, secret } : null;
}

/** The start of the token, safe to display: `sl_0192ab…`. */
export function apiKeyHint(prefix: string, id: ApiKeyId): string {
	return `${prefix}${id.replaceAll('-', '').slice(0, HINT_LENGTH)}…`;
}
