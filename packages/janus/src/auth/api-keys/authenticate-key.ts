/**
 * `authenticate` for an API key: the principal a key-shaped bearer presents,
 * or `null` for anonymous. Runs before any session lookup.
 */

import { timingSafeEqual } from 'node:crypto';
import type { ResolvedConfig } from '../config';
import { type AnyUser, type Context, toUser } from '../context';
import type { ApiKeyRecord, ApiKeyStore } from '../port/types';
import { hashSecret } from '../secrets';
import type {
	KeyAuthenticated,
	ServiceKeyAuthenticated,
	UserApiKey,
} from '../types';
import { toApiKey } from './to-api-key';
import { parseApiKeyToken } from './token';

/** Whether a token is shaped like one of this instance's keys. */
export function isKeyShaped(prefix: string, token: string): boolean {
	return parseApiKeyToken(prefix, token) !== null;
}

/**
 * The principal a key-shaped `token` stands for, or `null` when the key is
 * unknown, wrong, revoked, lapsed, or its user is gone, inactive or of
 * another type than asked for.
 *
 * Nothing is renewed. The key's `lastUsedAt` is written at most once per
 * `lastUsedEvery`; a store outage rejects with `STORE_FAILED`, never `null`.
 */
export async function authenticateKey(
	context: Context,
	keys: ApiKeyStore,
	token: string,
	options: { readonly type?: string; readonly service?: boolean } | undefined,
): Promise<KeyAuthenticated<AnyUser> | ServiceKeyAuthenticated | null> {
	const settings = context.config.apiKeys;
	if (settings === null) return null;
	const parsed = parseApiKeyToken(settings.prefix, token);
	if (parsed === null) return null;

	const record = await keys.findApiKey(parsed.id);
	if (record === null) return null;

	// Compared as fixed-length digests, in constant time.
	const presented = Buffer.from(hashSecret(parsed.secret), 'hex');
	const stored = Buffer.from(record.secretHash, 'hex');
	if (
		presented.length !== stored.length ||
		!timingSafeEqual(presented, stored)
	) {
		return null;
	}

	const now = context.clock.now();
	if (
		record.revokedAt !== null ||
		(record.expiresAt !== null && record.expiresAt.getTime() <= now.getTime())
	) {
		return null;
	}

	// A service key belongs to its object: no user to find, and no type to
	// match. It is answered only to a caller that asked for service keys.
	if (record.userId === null) {
		if (options?.service !== true || options.type !== undefined) return null;
		return serviceKeyPrincipal(settings, keys, record, token, now);
	}

	const user = await context.store.users.findUser(record.userId);
	if (
		user === null ||
		!user.active ||
		!settings.types.has(user.type) ||
		(options?.type !== undefined && user.type !== options.type)
	) {
		return null;
	}

	const apiKey = (await touch(settings, keys, record, now)) as UserApiKey;
	return {
		via: 'apiKey',
		user: toUser(context, user),
		apiKey,
		scopes: apiKey.scopes,
		bound: apiKey.bound,
		session: null,
		token,
		renewed: false,
	};
}

/**
 * Throttled: one write of `lastUsedAt` per `lastUsedEvery`, so a busy key
 * costs no write per request. The key stands either way. A key used within
 * the window is not even asked: the record in hand says so.
 */
async function touch(
	settings: NonNullable<ResolvedConfig['apiKeys']>,
	keys: ApiKeyStore,
	record: ApiKeyRecord,
	now: Date,
) {
	const staleBefore = new Date(now.getTime() - settings.lastUsedEveryMs);
	const stale =
		record.lastUsedAt === null ||
		record.lastUsedAt.getTime() < staleBefore.getTime();
	const touched =
		stale && (await keys.touchApiKey(record.id, now, staleBefore));
	return toApiKey(
		settings.prefix,
		touched ? { ...record, lastUsedAt: now } : record,
	);
}

/** The principal of a service key: the key itself, its owner object and its scopes. */
async function serviceKeyPrincipal(
	settings: NonNullable<ResolvedConfig['apiKeys']>,
	keys: ApiKeyStore,
	record: ApiKeyRecord,
	token: string,
	now: Date,
): Promise<ServiceKeyAuthenticated | null> {
	// A record without its owner or scopes was not made by `createService`.
	if (record.bound === undefined || record.scopes === undefined) return null;
	const apiKey = await touch(settings, keys, record, now);
	return {
		via: 'serviceKey',
		apiKey,
		scopes: record.scopes,
		bound: { type: record.bound.type, id: record.bound.id },
		user: null,
		session: null,
		token,
		renewed: false,
	};
}
