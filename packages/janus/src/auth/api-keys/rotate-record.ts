/** The record `apiKeys.rotateOwned` stores for the new key: the old key's settings, or the edits over them. */

import { mintId } from '../../ids/id';
import type { ApiKeyBound, ApiKeyRecord } from '../port/types';
import type { checkEdits } from './edit-checks';

export function replacement(
	old: ApiKeyRecord,
	edits: ReturnType<typeof checkEdits>,
	scopes: readonly string[],
	bound: ApiKeyBound,
	lifetimeMs: number | null,
	made: { readonly secretHash: string; readonly createdAt: Date },
): ApiKeyRecord {
	const details = edits.details ?? old.details;
	return {
		id: mintId(),
		userId: null,
		name: edits.name ?? old.name,
		secretHash: made.secretHash,
		createdAt: made.createdAt,
		expiresAt:
			lifetimeMs === null
				? null
				: new Date(made.createdAt.getTime() + lifetimeMs),
		lastUsedAt: null,
		revokedAt: null,
		scopes: [...scopes],
		bound,
		...(details === undefined ? {} : { details: structuredClone(details) }),
	};
}
