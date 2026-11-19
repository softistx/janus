/** `apiKeys.get` and `apiKeys.list`: reading keys, one or a user's page. */

import { isId } from '../../ids/id';
import { invalidCursor, pageLimit } from '../../pagination/cursor-page';
import { refId } from '../context';
import type { ApiKeyStore } from '../port/types';
import type { ApiKeysApi, UserApiKey } from '../types';
import { boundMethods, isBound } from './shape';
import { toApiKey } from './to-api-key';
import { listUserBound } from './user-bound';

type Api = ApiKeysApi<{
	readonly id: string;
	readonly type: string;
}>['apiKeys'];

export function readApi(
	prefix: string,
	keys: ApiKeyStore,
): Pick<Api, 'get' | 'list'> {
	return {
		async get(id, options) {
			if (typeof id !== 'string' || !isId(id)) return null;

			const record = await keys.findApiKey(id);
			if (record === null) return null;
			// Another user's key is no key at all: a request-supplied id must
			// not tell which keys exist.
			if (
				typeof options === 'object' &&
				options !== null &&
				'owner' in options &&
				record.userId !== refId(options.owner)
			) {
				return null;
			}
			return toApiKey(prefix, record);
		},

		async list(user, options) {
			const owner = refId(user);
			const after = options?.after ?? null;
			if (after !== null && !isId(after)) {
				throw invalidCursor('apiKeys.list', after);
			}
			const first = pageLimit(options?.limit, 'apiKeys.list');
			const bound = options?.bound;
			// A store without `bound` would drop what binds a key: refuse before any read.
			if (bound !== undefined) boundMethods(keys, 'apiKeys.list');
			// Nothing can be bound to what is no bound shape.
			if (bound !== undefined && bound !== null && !isBound(bound)) {
				return { items: [], nextCursor: null };
			}
			if (!isId(owner)) return { items: [], nextCursor: null };

			const found =
				bound === undefined
					? await keys.listUserApiKeys(owner, { first, after })
					: await listUserBound(
							keys,
							owner,
							bound === null ? null : { type: bound.type, id: bound.id },
							{ first, after },
						);
			return {
				items: found.items.map(
					(record) => toApiKey(prefix, record) as UserApiKey,
				),
				nextCursor: found.nextCursor,
			};
		},
	};
}
