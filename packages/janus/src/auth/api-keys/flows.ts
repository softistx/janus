/** The `auth.apiKeys` surface: create, get, list, revoke, revokeAll, and the bound and expiry methods beside. */

import { NotFoundError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { type Context, refId } from '../context';
import type { ApiKeyStore } from '../port/types';
import type { ApiKeysApi, ServiceKeysApi } from '../types';
import { boundApi } from './bound';
import { createApiKey } from './create';
import { keysRevoked, ownerForEvent } from './events';
import { expiryApi } from './expiry';
import { readApi } from './read';
import { serviceApi } from './service-flows';

/** `ApiKeysApi`, degenericised: `janus()` casts it to the typed form once. */
type ApiKeysOnly = ApiKeysApi<{
	readonly id: string;
	readonly type: string;
}>['apiKeys'];
type InternalApiKeysApi = ApiKeysOnly &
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

	const api: ApiKeysOnly = {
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
	return settings.service === null
		? (api as InternalApiKeysApi)
		: { ...api, ...serviceApi(context, settings, keys) };
}
