/** `apiKeys.updateOwned`: rename, re-scope or re-describe a standing service key. */

import { NotFoundError } from '../../errors/janus-error';
import type { Context } from '../context';
import type { ApiKeyBound, ApiKeyStore, ApiKeyUpdate } from '../port/types';
import type { ApiKey, Principal, UpdateServiceKeyInput } from '../types';
import { assertFreshCreator, checkName, type Settings } from './create/checks';
import { checkDetails } from './create/service-checks';
import { authorizeOwned, findStandingOwned } from './owned-checks';
import { checkScopes, updateMethod } from './shape';
import { toApiKey } from './to-api-key';

const WHERE = 'apiKeys.updateOwned';

type Current = Principal<{ readonly id: string; readonly type: string }>;

/** The fields given, each checked; absent ones are left out of the patch. */
function checkPatch(given: UpdateServiceKeyInput | undefined): ApiKeyUpdate {
	const patch = typeof given === 'object' && given !== null ? given : {};
	const scopes = checkScopes(patch.scopes, WHERE);
	return {
		...(patch.name === undefined ? {} : { name: checkName(patch.name, WHERE) }),
		...(scopes === undefined ? {} : { scopes }),
		...(patch.details === undefined
			? {}
			: {
					details:
						patch.details === null ? null : checkDetails(patch.details, WHERE),
				}),
	} as ApiKeyUpdate;
}

export async function updateOwnedKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Current,
	owner: ApiKeyBound,
	id: string,
	input: UpdateServiceKeyInput,
): Promise<ApiKey> {
	assertFreshCreator(context, settings, current, WHERE);
	const patch = checkPatch(input);
	const update = updateMethod(keys, WHERE);

	const record = await findStandingOwned(
		keys,
		owner,
		id,
		context.clock.now(),
		WHERE,
	);
	// Nothing to write: the key as it is, for whoever may see it.
	if (Object.keys(patch).length === 0) return toApiKey(settings.prefix, record);

	await authorizeOwned(
		context,
		settings,
		current,
		owner,
		patch.scopes ?? record.scopes ?? [],
		WHERE,
	);
	const written = await update(record.id, patch);
	// Revoked or replaced since it was read: it is no longer there to change.
	if (written === null) {
		throw new NotFoundError(`${WHERE}: no such service key`);
	}
	return toApiKey(settings.prefix, written);
}
