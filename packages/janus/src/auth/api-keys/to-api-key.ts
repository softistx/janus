import type { ApiKeyRecord } from '../port/types';
import type { ApiKey } from '../types';
import { apiKeyHint } from './token';

/**
 * A key as application code sees it: the record without its hash, with a
 * hint, and `null` for the fields a key made without them does not hold.
 */
export function toApiKey(prefix: string, record: ApiKeyRecord): ApiKey {
	const {
		secretHash: _hash,
		scopes,
		bound,
		details,
		expiryNotifiedAt,
		replacedBy,
		...key
	} = record;
	return {
		...key,
		hint: apiKeyHint(prefix, record.id),
		scopes: scopes ?? null,
		bound: bound ?? null,
		details: details === undefined ? null : structuredClone(details),
		expiryNotifiedAt: expiryNotifiedAt ?? null,
		replacedBy: replacedBy ?? null,
	};
}
