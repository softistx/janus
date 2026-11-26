/** The record of a new service key, minted once: `createService` and `rotateOwned` both make one. */

import { mintId } from '../../../ids/id';
import type { Clock } from '../../../time/clock';
import type { ApiKeyBound, ApiKeyRecord } from '../../port/types';
import { hashSecret, mintSecret } from '../../secrets';

export interface NewServiceKey {
	readonly name: string;
	readonly owner: ApiKeyBound;
	readonly scopes: readonly string[];
	/** `null` for a key that never expires. */
	readonly lifetimeMs: number | null;
	readonly details: Readonly<Record<string, unknown>> | undefined;
}

/** A fresh id and secret, and the record that stores them. Nothing is written. */
export function mintServiceKey(
	clock: Clock,
	{ name, owner, scopes, lifetimeMs, details }: NewServiceKey,
): {
	readonly id: string;
	readonly secret: string;
	readonly record: ApiKeyRecord;
} {
	const secret = mintSecret();
	const id = mintId();
	const createdAt = clock.now();
	const record: ApiKeyRecord = {
		id,
		userId: null,
		name,
		secretHash: hashSecret(secret),
		createdAt,
		expiresAt:
			lifetimeMs === null ? null : new Date(createdAt.getTime() + lifetimeMs),
		lastUsedAt: null,
		revokedAt: null,
		scopes,
		bound: owner,
		...(details === undefined ? {} : { details }),
	};
	return { id, secret, record };
}
