import type {
	ApiKeyBound,
	ApiKeyRecord,
	ApiKeyStore,
} from '../../../../auth/port/types';
import { equal } from '../../../assert';
import { apiKey } from '../../fixtures';

export const group = 'apiKeys';
export const at = (iso: string) => new Date(iso);
const owner: ApiKeyBound = { type: 'account', id: 'a1' };

/** A standing service key that has been used and notified, so an update can be seen not to touch them. */
export const service = (overrides: Partial<ApiKeyRecord> = {}) =>
	apiKey({
		userId: null,
		expiresAt: at('2027-01-01T00:00:00.000Z'),
		lastUsedAt: at('2026-02-01T00:00:00.000Z'),
		expiryNotifiedAt: at('2026-12-01T00:00:00.000Z'),
		scopes: ['mail:send'],
		bound: owner,
		details: { domains: ['example.org'] },
		...overrides,
	});

export const update = (store: ApiKeyStore) =>
	store.updateApiKey as NonNullable<ApiKeyStore['updateApiKey']>;

/** The key as stored, which must still be `expected`: a refused update wrote nothing. */
export async function unchanged(
	store: ApiKeyStore,
	expected: ApiKeyRecord,
	what: string,
): Promise<void> {
	equal(await store.findApiKey(expected.id), expected, what);
}
