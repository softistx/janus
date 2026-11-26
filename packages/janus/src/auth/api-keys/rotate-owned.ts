/** `apiKeys.rotateOwned`: a new service key in place of a standing one, the old token living on for a grace period. */

import { ApiKeyRefusedError } from '../../errors/janus-error';
import { mintId } from '../../ids/id';
import type { Context } from '../context';
import type { ApiKeyBound, ApiKeyRecord, ApiKeyStore } from '../port/types';
import { hashSecret, mintSecret } from '../secrets';
import type {
	Principal,
	RotatedServiceKey,
	RotateServiceKeyInput,
} from '../types';
import { settleInsert } from './create/after-insert';
import {
	assertFreshCreator,
	checkCreatorStands,
	loadCreator,
	type Settings,
} from './create/checks';
import { checkServiceLifetime, limitReached } from './create/service-checks';
import {
	checkEdits,
	checkGrace,
	findOwnedStanding,
	notStanding,
} from './edit-checks';
import { countOwnedStanding } from './owned';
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
	const lifetimeMs = checkServiceLifetime(settings, input?.lifetime);
	const graceMs = checkGrace(input?.grace, WHERE);
	boundMethods(keys, WHERE);
	const store = updateMethods(keys, WHERE);

	const user = await loadCreator(context, settings, current, WHERE);
	const old = await findOwnedStanding(keys, owner, id, clock.now(), WHERE);
	const bound = { type: owner.type, id: owner.id };
	const scopes = edits.scopes ?? old.scopes ?? [];
	const name = edits.name ?? old.name;
	const details = edits.details ?? old.details;
	if (
		!(await service.authorize({
			user: { id: user.id, type: user.type },
			owner: bound,
			scopes,
		}))
	) {
		throw new ApiKeyRefusedError(
			`${WHERE}: the application refused this service key`,
			{ userId: user.id },
		);
	}
	// The key being replaced does not count: a full owner can still rotate.
	if (
		(await countOwnedStanding(
			keys,
			bound,
			clock.now(),
			service.maxActive,
			WHERE,
			old.id,
		)) >= service.maxActive
	) {
		throw limitReached(service.maxActive, WHERE);
	}

	const secret = mintSecret();
	const newId = mintId();
	const createdAt = clock.now();
	const record: ApiKeyRecord = {
		id: newId,
		userId: null,
		name,
		secretHash: hashSecret(secret),
		createdAt,
		expiresAt:
			lifetimeMs === null ? null : new Date(createdAt.getTime() + lifetimeMs),
		lastUsedAt: null,
		revokedAt: null,
		scopes: [...scopes],
		bound,
		...(details === undefined ? {} : { details: structuredClone(details) }),
	};
	// The new key first: a failure after it revokes it, and the old key is untouched.
	await keys.insertApiKey(record);

	let claimed: ApiKeyRecord | null = null;
	await settleInsert(
		keys,
		clock,
		newId,
		(async () => {
			const standing = await countOwnedStanding(
				keys,
				bound,
				clock.now(),
				service.maxActive + 1,
				WHERE,
				old.id,
			);
			if (standing > service.maxActive) {
				throw limitReached(service.maxActive, WHERE);
			}
			await checkCreatorStands(context, current, user.id, WHERE);

			// One rotation wins: the store writes `replacedBy` once.
			const now = clock.now();
			const ends = Math.min(
				old.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY,
				now.getTime() + graceMs,
			);
			claimed = await store.update(old.id, {
				expiresAt: new Date(ends),
				replacedBy: newId,
				expiryNotifiedAt: now,
			});
			if (claimed === null) throw notStanding(old.id, WHERE);
		})(),
		'a service key',
	);

	let previous = claimed as unknown as ApiKeyRecord;
	if (graceMs === 0) {
		const revokedAt = clock.now();
		// Already lapsed by the claim: a failed revoke only leaves it unmarked.
		const [revoked] = await Promise.allSettled([
			keys.revokeApiKey(old.id, revokedAt),
		]);
		if (revoked.status === 'fulfilled' && revoked.value) {
			previous = { ...previous, revokedAt };
		} else if (revoked.status === 'rejected') {
			process.emitWarning(
				'janus: a replaced service key could not be marked revoked; it has lapsed',
				{ code: 'JANUS_API_KEY_REVOKE_FAILED' },
			);
		}
	}

	return {
		apiKey: toApiKey(settings.prefix, record),
		token: apiKeyToken(settings.prefix, newId, secret),
		previous: toApiKey(settings.prefix, previous),
	};
}
