/** `apiKeys.rotateOwned`: a new service key in place of a standing one, the old token living on for a grace period. */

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
import { checkServiceExpiry, expiryOf } from './create/service-checks';
import { checkEdits, checkGrace, findOwnedStanding } from './edit-checks';
import { checkRotation } from './rotate-checks';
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
	const graceMs = checkGrace(input?.grace, service.maxGraceMs, WHERE);
	boundMethods(keys, WHERE);
	const { update } = updateMethods(keys, WHERE);

	const user = await loadCreator(context, settings, current, WHERE);
	const old = await findOwnedStanding(keys, owner, id, clock.now(), WHERE);
	// With no lifetime and no instant, the new key ends when the old one did.
	const expiry = checkServiceExpiry(
		settings,
		input,
		clock.now(),
		WHERE,
		old.expiresAt === null ? { lifetimeMs: null } : { at: old.expiresAt },
	);
	const bound = { type: owner.type, id: owner.id };
	const scopes = edits.scopes ?? old.scopes ?? [];
	await checkRotation(keys, service, {
		user,
		bound,
		scopes,
		now: clock.now(),
		oldId: old.id,
		where: WHERE,
	});

	const secret = mintSecret();
	const createdAt = clock.now();
	const record = replacement(
		old,
		edits,
		scopes,
		bound,
		expiryOf(expiry, createdAt),
		{ secretHash: hashSecret(secret), createdAt },
	);
	// The new key first: a failure before the claim revokes it, and the old key is untouched.
	// A claim write that fails and cannot be read back is the one unsure case (see claimOld).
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
