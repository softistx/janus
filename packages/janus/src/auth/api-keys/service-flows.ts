/** The service half of `auth.apiKeys`: createService, createServiceAsSystem, listOwned, revokeOwned, updateOwned and rotateOwned. */

import { NotFoundError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { invalidCursor, pageLimit } from '../../pagination/cursor-page';
import type { Context } from '../context';
import type { ApiKeyStore } from '../port/types';
import type { ServiceKeysApi } from '../types';
import type { Settings } from './create/checks';
import { createServiceKey, createServiceKeyAsSystem } from './create/service';
import { listOwnedRecords } from './owned';
import { rotateOwnedKey } from './rotate-owned';
import { isBound } from './shape';
import { toApiKey } from './to-api-key';
import { updateOwnedKey } from './update-owned';

type Service = ServiceKeysApi<{
	readonly id: string;
	readonly type: string;
}>['apiKeys'];

/** Only built when `apiKeys.service` is configured. */
export function serviceApi(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
): Service {
	const { clock } = context;
	return {
		async createService(current, input) {
			return createServiceKey(context, settings, keys, current, input);
		},

		async createServiceAsSystem(system, input) {
			return createServiceKeyAsSystem(context, settings, keys, system, input);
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

		async updateOwned(current, owner, id, input) {
			return updateOwnedKey(context, settings, keys, current, owner, id, input);
		},

		async rotateOwned(current, owner, id, input) {
			return rotateOwnedKey(context, settings, keys, current, owner, id, input);
		},
	};
}
