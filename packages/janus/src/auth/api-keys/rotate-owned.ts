/** `apiKeys.rotateOwned`: a new service key in place of a standing one, the old token living on for a grace period. */

import { ApiKeyRefusedError } from '../../errors/janus-error';
import type { Context } from '../context';
import type { ApiKeyBound, ApiKeyStore } from '../port/types';
import { hashSecret, mintSecret } from '../secrets';
import type {
	Principal,
	RotatedServiceKey,
	RotateServiceKeyInput,
} from '../types';
import { settleInsert } from './create/after-insert';
import {
	assertFreshCreator,
	loadCreator,
	type Settings,
} from './create/checks';
import { checkServiceLifetime, limitReached } from './create/service-checks';
import { checkEdits, checkGrace, findOwnedStanding } from './edit-checks';
import { countOwnedStanding } from './owned';
import { claimOld, endAtOnce } from './rotate-claim';
import { replacement } from './rotate-record';
import { boundMethods, updateMethods } from './shape';
import { toApiKey } from './to-api-key';
import { apiKeyToken } from './token';

const WHERE = 'apiKeys.rotateOwned';

export async function rotateOwnedKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Principal<{ readonly id: string; readonly type: string }>,
	owner: ApiKeyBound,
	id: string,
	input: RotateServiceKeyInput<string | number>,
): Promise<RotatedServiceKey> {
	const service = settings.service;
	if (service === null) {
		throw new TypeError(`${WHERE} needs janus({ apiKeys: { service } })`);
	}
	const { clock } = context;
	assertFreshCreator(context, settings, current, WHERE);
	const edits = checkEdits(input, WHERE);
	const lifetimeMs = checkServiceLifetime(settings, input?.lifetime, WHERE);
	const graceMs = checkGrace(input?.grace, service.maxGraceMs, WHERE);
	boundMethods(keys, WHERE);
	const { update } = updateMethods(keys, WHERE);

	const user = await loadCreator(context, settings, current, WHERE);
	const old = await findOwnedStanding(keys, owner, id, clock.now(), WHERE);
	const bound = { type: owner.type, id: owner.id };
	const scopes = edits.scopes ?? old.scopes ?? [];
	const authorized = await service.authorize({
		user: { id: user.id, type: user.type },
		owner: bound,
		scopes,
	});
	if (!authorized) {
		throw new ApiKeyRefusedError(
			`${WHERE}: the application refused this service key`,
			{ userId: user.id },
		);
	}
	// The key being replaced does not count: a full owner can still rotate.
	const held = await countOwnedStanding(
		keys,
		bound,
		clock.now(),
		service.maxActive,
		WHERE,
		old.id,
	);
	if (held >= service.maxActive) throw limitReached(service.maxActive, WHERE);

	const secret = mintSecret();
	const record = replacement(old, edits, scopes, bound, lifetimeMs, {
		secretHash: hashSecret(secret),
		createdAt: clock.now(),
	});
	// The new key first: a failure after it revokes it, and the old key is untouched.
	await keys.insertApiKey(record);
	const claimed = await settleInsert(
		keys,
		clock,
		record.id,
		claimOld({
			context,
			keys,
			update,
			current,
			userId: user.id,
			bound,
			maxActive: service.maxActive,
			old,
			newId: record.id,
			graceMs,
			where: WHERE,
		}),
		'a service key',
	);
	const previous =
		graceMs === 0 ? await endAtOnce(context, keys, claimed) : claimed;

	return {
		apiKey: toApiKey(settings.prefix, record),
		token: apiKeyToken(settings.prefix, record.id, secret),
		previous: toApiKey(settings.prefix, previous),
	};
}
