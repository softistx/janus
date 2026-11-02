import type { ApiKeyRecord } from '../../auth/port/types';
import { mintId } from '../../ids/id';

/** A standing key; override what a case is about. */
export function apiKey(overrides: Partial<ApiKeyRecord> = {}): ApiKeyRecord {
	return {
		id: mintId(),
		userId: mintId(),
		name: 'ci',
		secretHash: 'a'.repeat(64),
		createdAt: new Date('2026-01-01T00:00:00.000Z'),
		expiresAt: new Date('2027-01-01T00:00:00.000Z'),
		lastUsedAt: null,
		revokedAt: null,
		...overrides,
	};
}
