/** What `apiKeys.updateOwned` and `apiKeys.rotateOwned` share: the edits they accept and the key they act on. */

import {
	ApiKeyInvalidError,
	ApiKeyNotStandingError,
	NotFoundError,
} from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { parseDuration } from '../../time/duration';
import type { ApiKeyBound, ApiKeyRecord, ApiKeyStore } from '../port/types';
import type { UpdateServiceKeyInput } from '../types';
import { checkDetails } from './create/service-checks';
import { checkName } from './create/values';
import { checkScopes, isBound } from './shape';

/** The edits as stored: only the fields the caller gave, each checked as `createService` checks it. */
export function checkEdits(
	input: UpdateServiceKeyInput | undefined,
	where: string,
): {
	name?: string;
	scopes?: readonly string[];
	details?: Readonly<Record<string, unknown>>;
} {
	const name =
		input?.name === undefined ? undefined : checkName(input.name, where);
	const scopes = checkScopes(input?.scopes, where);
	const details = checkDetails(input?.details, where);
	return {
		...(name === undefined ? {} : { name }),
		...(scopes === undefined ? {} : { scopes }),
		...(details === undefined ? {} : { details }),
	};
}

/** The grace period in ms: `0` (or none) for none, else a duration; refused with `API_KEY_INVALID` as a request value. */
export function checkGrace(
	grace: unknown,
	maxGraceMs: number,
	where: string,
): number {
	if (grace === undefined || grace === 0) return 0;
	const shaped =
		typeof grace === 'number'
			? Number.isFinite(grace) && grace > 0
			: typeof grace === 'string' &&
				/^\d+(?:\.\d+)?(?:ms|s|m|h|d)$/.test(grace) &&
				Number.parseFloat(grace) > 0;
	if (!shaped) {
		throw new ApiKeyInvalidError(
			`${where}: grace must be 0 or a duration such as "1h"`,
			{ field: 'grace' },
		);
	}
	const ms = parseDuration(grace as number, where);
	if (ms > maxGraceMs) {
		throw new ApiKeyInvalidError(
			`${where}: grace is longer than the configured service.maxGrace`,
			{ field: 'grace' },
		);
	}
	return ms;
}

export function notStanding(where: string): ApiKeyNotStandingError {
	return new ApiKeyNotStandingError(
		`${where}: the service key is revoked, expired or already replaced`,
	);
}

/**
 * The service key `id` of `owner`, when it stands. `NOT_FOUND` for an id that
 * is no service key of that owner (a user's key, another object's, an unknown
 * one), `API_KEY_NOT_STANDING` for one revoked, lapsed or replaced.
 */
export async function findOwnedStanding(
	keys: ApiKeyStore,
	owner: ApiKeyBound,
	id: string,
	now: Date,
	where: string,
): Promise<ApiKeyRecord> {
	const missing = () => new NotFoundError(`${where}: no such service key`);
	if (typeof id !== 'string' || !isId(id) || !isBound(owner)) throw missing();
	const record = await keys.findApiKey(id);
	if (
		record === null ||
		record.userId !== null ||
		record.scopes === undefined ||
		record.bound?.type !== owner.type ||
		record.bound.id !== owner.id
	) {
		throw missing();
	}
	if (
		record.revokedAt !== null ||
		record.replacedBy !== undefined ||
		(record.expiresAt !== null && record.expiresAt.getTime() <= now.getTime())
	) {
		throw notStanding(where);
	}
	return record;
}
