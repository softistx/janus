import type { ApiKeyRecord } from '../port/types';
import type { ApiKey } from '../types';
import { apiKeyHint } from './token';

/** A key as application code sees it: the record without its hash, with a hint. */
export function toApiKey(prefix: string, record: ApiKeyRecord): ApiKey {
	const { secretHash: _hash, ...key } = record;
	return { ...key, hint: apiKeyHint(prefix, record.id) };
}
