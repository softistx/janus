/** `apiKeys.expiring` and `apiKeys.markExpiryNotified`: what a daily sweep reads and records. */

import { NotFoundError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { invalidCursor, pageLimit } from '../../pagination/cursor-page';
import { parseDuration } from '../../time/duration';
import type { Context } from '../context';
import type { ApiKeyStore } from '../port/types';
import type { ApiKeysApi, UserApiKey } from '../types';
import { expiryMethods } from './shape';
import { toApiKey } from './to-api-key';

type Api = ApiKeysApi<{
	readonly id: string;
	readonly type: string;
}>['apiKeys'];

export function expiryApi(
	context: Context,
	prefix: string,
	keys: ApiKeyStore,
): Pick<Api, 'expiring' | 'markExpiryNotified'> {
	const { clock } = context;

	return {
		async expiring(options) {
			const store = expiryMethods(keys, 'apiKeys.expiring');
			const withinMs = parseDuration(
				options?.within,
				'apiKeys.expiring: within',
			);
			const after = options?.after ?? null;
			if (after !== null && !isId(after)) {
				throw invalidCursor('apiKeys.expiring', after);
			}
			const first = pageLimit(options?.limit, 'apiKeys.expiring');
			const now = clock.now();

			const found = await store.list({
				now,
				before: new Date(now.getTime() + withinMs),
				first,
				after,
			});
			return {
				// A service key has no user to warn: the sweep is for user keys. A
				// replaced key is already being swapped out: nobody is left to warn.
				items: found.items
					.filter(
						(record) =>
							record.userId !== null && record.replacedBy === undefined,
					)
					.map((record) => toApiKey(prefix, record) as UserApiKey),
				nextCursor: found.nextCursor,
			};
		},

		async markExpiryNotified(id) {
			const store = expiryMethods(keys, 'apiKeys.markExpiryNotified');
			const missing = () =>
				new NotFoundError('apiKeys.markExpiryNotified: no such API key');
			if (typeof id !== 'string' || !isId(id)) throw missing();

			if (await store.mark(id, clock.now())) return true;
			// Not written: already notified, or no key at all.
			if ((await keys.findApiKey(id)) === null) throw missing();
			return false;
		},
	};
}
