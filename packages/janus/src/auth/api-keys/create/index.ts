/** `apiKeys.create`: checks who asks and what for, inserts, then counts. */

import { mintId } from '../../../ids/id';
import type { Context } from '../../context';
import type { ApiKeyStore } from '../../port/types';
import { hashSecret, mintSecret } from '../../secrets';
import type { CreatedApiKey, Principal, UserApiKey } from '../../types';
import { keyCreated } from '../events';
import { toApiKey } from '../to-api-key';
import { apiKeyToken } from '../token';
import {
	type CreateInput,
	checkAfterInsert,
	checkBeforeInsert,
	type Settings,
} from './checks';

export async function createApiKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Principal<{ readonly id: string; readonly type: string }>,
	input: CreateInput,
): Promise<CreatedApiKey> {
	const { clock } = context;
	const { user, name, lifetimeMs, extra } = await checkBeforeInsert(
		context,
		settings,
		keys,
		current,
		input,
	);

	const secret = mintSecret();
	const id = mintId();
	const createdAt = clock.now();
	const record = {
		id,
		userId: user.id,
		name,
		secretHash: hashSecret(secret),
		createdAt,
		expiresAt: new Date(createdAt.getTime() + lifetimeMs),
		lastUsedAt: null,
		revokedAt: null,
		...extra,
	};

	// The count after the insert stays as the race guard — two creations
	// racing at the limit both insert, both count the other, and both are
	// refused — so the limit is never exceeded.
	await keys.insertApiKey(record);
	const [after] = await Promise.allSettled([
		checkAfterInsert(context, settings, keys, current, user.id),
	]);
	if (after.status === 'rejected') {
		// No refusal and no outage leaves a standing key nobody holds — unless
		// the revoke fails too, which is warned of below; the token is only
		// answered when the checks pass.
		const [revoked] = await Promise.allSettled([
			keys.revokeApiKey(id, clock.now()),
		]);
		if (revoked.status === 'rejected') {
			process.emitWarning(
				`janus: an API key could not be revoked after its creation failed: ${
					revoked.reason instanceof Error
						? revoked.reason.name
						: typeof revoked.reason
				}`,
				{ code: 'JANUS_API_KEY_REVOKE_FAILED' },
			);
		}
		throw after.reason;
	}

	await keyCreated(context, user, createdAt);
	return {
		apiKey: toApiKey(settings.prefix, record) as UserApiKey,
		token: apiKeyToken(settings.prefix, id, secret),
	};
}
