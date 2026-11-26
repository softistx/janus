/** What `updateOwned` and `rotateOwned` check alike: the key stands and is this owner's, and the application agrees. */

import { ApiKeyRefusedError, NotFoundError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import type { Context } from '../context';
import type { ApiKeyBound, ApiKeyRecord, ApiKeyStore } from '../port/types';
import type { Principal } from '../types';
import { loadCreator, type Settings } from './create/checks';
import { isBound } from './shape';

type Current = Principal<{ readonly id: string; readonly type: string }>;

/**
 * The standing service key `id` of `owner`: not revoked, not lapsed, not
 * replaced. `NOT_FOUND` for anything else — a user's key, another owner's,
 * an unknown id — so none is told from the others.
 */
export async function findStandingOwned(
	keys: ApiKeyStore,
	owner: unknown,
	id: unknown,
	now: Date,
	where: string,
): Promise<ApiKeyRecord> {
	const missing = () => new NotFoundError(`${where}: no such service key`);
	if (typeof id !== 'string' || !isId(id) || !isBound(owner)) throw missing();
	const record = await keys.findApiKey(id);
	if (
		record === null ||
		record.userId !== null ||
		record.bound?.type !== owner.type ||
		record.bound.id !== owner.id ||
		record.revokedAt !== null ||
		record.replacedBy !== undefined ||
		(record.expiresAt !== null && record.expiresAt.getTime() <= now.getTime())
	) {
		throw missing();
	}
	return record;
}

/** The acting user, read again, and `service.authorize`'s answer on `scopes`: `API_KEY_REFUSED` when it is `false`. */
export async function authorizeOwned(
	context: Context,
	settings: Settings,
	current: Current,
	owner: ApiKeyBound,
	scopes: readonly string[],
	where: string,
) {
	const service = settings.service;
	if (service === null) {
		throw new TypeError(`${where} needs janus({ apiKeys: { service } })`);
	}
	const user = await loadCreator(context, settings, current, where);
	if (
		!(await service.authorize({
			user: { id: user.id, type: user.type },
			owner: { type: owner.type, id: owner.id },
			scopes,
		}))
	) {
		throw new ApiKeyRefusedError(
			`${where}: the application refused this service key`,
			{ userId: user.id },
		);
	}
	return user;
}
