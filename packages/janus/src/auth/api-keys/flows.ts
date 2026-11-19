/** The `auth.apiKeys` surface: create, get, list, revoke, revokeAll, and the bound and expiry methods beside. */

import { NotFoundError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { invalidCursor, pageLimit } from '../../pagination/cursor-page';
import { type Context, refId } from '../context';
import type { ApiKeyStore } from '../port/types';
import type { ApiKeysApi, ServiceKeysApi } from '../types';
import { boundApi } from './bound';
import { createApiKey } from './create';
import { createServiceKey } from './create/service';
import { keysRevoked, ownerForEvent } from './events';
import { expiryApi } from './expiry';
import { listOwnedRecords } from './owned';
import { readApi } from './read';
import { isBound } from './shape';
import { toApiKey } from './to-api-key';

/** `ApiKeysApi`, degenericised: `janus()` casts it to the typed form once. */
type InternalApiKeysApi = ApiKeysApi<{
	readonly id: string;
	readonly type: string;
}>['apiKeys'] &
	ServiceKeysApi<{
		readonly id: string;
		readonly type: string;
	}>['apiKeys'];

/** The `apiKeys` of an instance whose `janus()` was given `apiKeys`. */
export function apiKeysApi(
	context: Context,
	keys: ApiKeyStore,
): InternalApiKeysApi {
	const settings = context.config.apiKeys;
	if (settings === null) {
		throw new TypeError('janus: apiKeysApi needs janus({ apiKeys })');
	}
	const { clock } = context;

	const api: InternalApiKeysApi = {
		async create(current, input) {
			return createApiKey(context, settings, keys, current, input);
		},

		async revoke(id, options) {
			const missing = () =>
				new NotFoundError('apiKeys.revoke: no such API key');
			if (typeof id !== 'string' || !isId(id)) throw missing();

			const record = await keys.findApiKey(id);
			if (record === null) throw missing();
			// Another user's key is no key at all: a request-supplied id must
			// not tell which keys exist.
			if (
				typeof options === 'object' &&
				options !== null &&
				'owner' in options &&
				record.userId !== refId(options.owner)
			) {
				throw missing();
			}
			const owner =
				record.userId === null
					? null
					: await ownerForEvent(context, record.userId);
			const at = clock.now();
			if (!(await keys.revokeApiKey(id, at))) throw missing();
			// Revoking a revoked key is no revoke, so no event.
			await keysRevoked(context, owner, at, record.revokedAt === null ? 1 : 0);
		},

		async createService(current, input) {
			return createServiceKey(context, settings, keys, current, input);
		},

		async listOwned(owner, page) {
			const after = page?.after ?? null;
			if (after !== null && !isId(after)) {
				throw invalidCursor('apiKeys.listOwned', after);
			}
			const first = pageLimit(page?.limit, 'apiKeys.listOwned');
			if (!isBound(owner)) return { items: [], nextCursor: null };
			const found = await listOwnedRecords(
				keys,
				owner,
				{ first, after },
				'apiKeys.listOwned',
			);
			return {
				items: found.items.map((record) => toApiKey(settings.prefix, record)),
				nextCursor: found.nextCursor,
			};
		},

		async revokeOwned(owner, id) {
			const missing = () =>
				new NotFoundError('apiKeys.revokeOwned: no such service key');
			if (typeof id !== 'string' || !isId(id) || !isBound(owner))
				throw missing();
			const record = await keys.findApiKey(id);
			// A user's key, or another object's, is no service key of this owner.
			if (
				record === null ||
				record.userId !== null ||
				record.bound?.type !== owner.type ||
				record.bound.id !== owner.id
			) {
				throw missing();
			}
			if (!(await keys.revokeApiKey(id, clock.now()))) throw missing();
		},

		async revokeAll(user) {
			const owner = refId(user);
			if (!isId(owner)) return 0;
			const who = await ownerForEvent(context, owner);
			const at = clock.now();
			const count = await keys.revokeUserApiKeys(owner, at);
			await keysRevoked(context, who, at, count);
			return count;
		},

		...readApi(settings.prefix, keys),
		...boundApi(context, settings.prefix, keys),
		...expiryApi(context, settings.prefix, keys),
	};
	// Without a `service` block the three service methods do not exist.
	if (settings.service === null) {
		for (const name of ['createService', 'listOwned', 'revokeOwned']) {
			Reflect.deleteProperty(api, name);
		}
	}
	return api;
}
