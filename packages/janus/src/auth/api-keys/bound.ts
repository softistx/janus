/** `apiKeys.listBound` and `apiKeys.revokeAllBound`: the keys of one bound object. */

import { isId } from '../../ids/id';
import { invalidCursor, pageLimit } from '../../pagination/cursor-page';
import { type Context, refId } from '../context';
import type { ApiKeyStore } from '../port/types';
import type { ApiKeysApi } from '../types';
import { keysRevoked, ownerForEvent } from './events';
import { boundMethods, isBound } from './shape';
import { toApiKey } from './to-api-key';

type Api = ApiKeysApi<{
	readonly id: string;
	readonly type: string;
}>['apiKeys'];

export function boundApi(
	context: Context,
	prefix: string,
	keys: ApiKeyStore,
): Pick<Api, 'listBound' | 'revokeAllBound'> {
	return {
		async listBound(object, page) {
			const store = boundMethods(keys, 'apiKeys.listBound');
			const after = page?.after ?? null;
			if (after !== null && !isId(after)) {
				throw invalidCursor('apiKeys.listBound', after);
			}
			const first = pageLimit(page?.limit, 'apiKeys.listBound');
			// Nothing can be bound to what is no bound shape.
			if (!isBound(object)) return { items: [], nextCursor: null };

			const found = await store.list(
				{ type: object.type, id: object.id },
				{ first, after },
			);
			return {
				items: found.items.map((record) => toApiKey(prefix, record)),
				nextCursor: found.nextCursor,
			};
		},

		async revokeAllBound(user, object) {
			const store = boundMethods(keys, 'apiKeys.revokeAllBound');
			const owner = refId(user);
			if (!isId(owner) || !isBound(object)) return 0;
			const who = await ownerForEvent(context, owner);
			const at = context.clock.now();
			const count = await store.revoke(
				owner,
				{ type: object.type, id: object.id },
				at,
			);
			await keysRevoked(context, who, at, count);
			return count;
		},
	};
}
