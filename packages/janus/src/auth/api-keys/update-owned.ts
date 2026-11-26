/** `apiKeys.updateOwned`: the name, scopes or details of a standing service key. */

import { ApiKeyRefusedError } from '../../errors/janus-error';
import type { Context } from '../context';
import type { ApiKeyBound, ApiKeyStore } from '../port/types';
import type { ApiKey, Principal, UpdateServiceKeyInput } from '../types';
import {
	assertFreshCreator,
	loadCreator,
	type Settings,
} from './create/checks';
import { checkEdits, findOwnedStanding, notStanding } from './edit-checks';
import { updateMethods } from './shape';
import { toApiKey } from './to-api-key';

const WHERE = 'apiKeys.updateOwned';

export async function updateOwnedKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Principal<{ readonly id: string; readonly type: string }>,
	owner: ApiKeyBound,
	id: string,
	input: UpdateServiceKeyInput,
): Promise<ApiKey> {
	const service = settings.service;
	if (service === null) {
		throw new TypeError(`${WHERE} needs janus({ apiKeys: { service } })`);
	}
	assertFreshCreator(context, settings, current, WHERE);
	const edits = checkEdits(input, WHERE);
	// A store that cannot write the edit is a wiring fault, found before any read.
	const store = updateMethods(keys, WHERE);

	const user = await loadCreator(context, settings, current, WHERE);
	const record = await findOwnedStanding(
		keys,
		owner,
		id,
		context.clock.now(),
		WHERE,
	);
	if (
		!(await service.authorize({
			user: { id: user.id, type: user.type },
			owner: { type: owner.type, id: owner.id },
			scopes: edits.scopes ?? record.scopes ?? [],
		}))
	) {
		throw new ApiKeyRefusedError(
			`${WHERE}: the application refused this service key`,
			{ userId: user.id },
		);
	}

	// Nothing to change: nothing is written.
	if (Object.keys(edits).length === 0) {
		return toApiKey(settings.prefix, record);
	}
	const next = await store.update(id, edits);
	// Revoked since it was read: the write refused it.
	if (next === null) throw notStanding(id, WHERE);
	return toApiKey(settings.prefix, next);
}
