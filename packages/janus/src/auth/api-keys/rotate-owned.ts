/** `apiKeys.rotateOwned`: a new service key beside the old one, which lapses after a grace. */

import { ApiKeyInvalidError, NotFoundError } from '../../errors/janus-error';
import { parseDuration } from '../../time/duration';
import type { Context } from '../context';
import type { ApiKeyBound, ApiKeyRecord, ApiKeyStore } from '../port/types';
import type {
	Principal,
	RotatedServiceKey,
	RotateServiceKeyInput,
} from '../types';
import { settleInsert } from './create/after-insert';
import {
	assertFreshCreator,
	checkCreatorStands,
	type Settings,
} from './create/checks';
import { checkServiceLifetime, limitReached } from './create/service-checks';
import { mintServiceKey } from './create/service-record';
import { countOwnedStanding } from './owned';
import { authorizeOwned, findStandingOwned } from './owned-checks';
import { boundMethods, updateMethod } from './shape';
import { toApiKey } from './to-api-key';
import { apiKeyToken } from './token';

const WHERE = 'apiKeys.rotateOwned';

type Current = Principal<{ readonly id: string; readonly type: string }>;

/** The grace in ms, `0` allowed: read from a request, so refused, never thrown as a `TypeError`. */
function checkGrace(grace: unknown, maxMs: number): number {
	const shaped =
		typeof grace === 'number'
			? Number.isFinite(grace) && grace >= 0
			: typeof grace === 'string' &&
				/^\d+(?:\.\d+)?(?:ms|s|m|h|d)$/.test(grace);
	const ms = !shaped
		? Number.NaN
		: grace === 0 ||
				(typeof grace === 'string' && Number.parseFloat(grace) === 0)
			? 0
			: parseDuration(grace as number, `${WHERE}: grace`);
	if (Number.isNaN(ms) || ms > maxMs) {
		throw new ApiKeyInvalidError(
			`${WHERE}: grace must be a duration from 0 up to apiKeys.service.maxGrace`,
			{ field: 'grace' },
		);
	}
	return ms;
}

/** The race guard: the owner's other keys, the new one included, fit `maxActive`, and the creator still stands. */
async function guardRoom(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Current,
	owner: ApiKeyBound,
	oldId: string,
	userId: string,
): Promise<void> {
	const maxActive = settings.service?.maxActive ?? 0;
	// The old key is not counted: it is the one being replaced.
	const standing = await countOwnedStanding(
		keys,
		owner,
		context.clock.now(),
		maxActive + 1,
		WHERE,
		oldId,
	);
	if (standing > maxActive) throw limitReached(maxActive, WHERE);
	await checkCreatorStands(context, current, userId, WHERE);
}

/** Marks `old` replaced and lapsing after the grace — or revoked, for a grace of 0. */
async function retire(
	keys: ApiKeyStore,
	now: Date,
	old: ApiKeyRecord,
	newId: string,
	graceMs: number,
): Promise<ApiKeyRecord> {
	const lapse = new Date(now.getTime() + graceMs);
	const written = await updateMethod(keys, WHERE)(old.id, {
		expiresAt:
			old.expiresAt !== null && old.expiresAt < lapse ? old.expiresAt : lapse,
		replacedBy: newId,
	});
	// Lost to a revoke, an update or another rotation.
	if (written === null) {
		throw new NotFoundError(`${WHERE}: no such service key`);
	}
	if (graceMs > 0) return written;
	await keys.revokeApiKey(old.id, now);
	return { ...written, revokedAt: now };
}

export async function rotateOwnedKey(
	context: Context,
	settings: Settings,
	keys: ApiKeyStore,
	current: Current,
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
	const graceMs = checkGrace(input?.grace, service.maxGraceMs);
	const lifetime = input?.lifetime;
	const chosenMs =
		lifetime === undefined
			? undefined
			: checkServiceLifetime(settings, lifetime);
	// A store that cannot update would leave the old key standing: before any write.
	boundMethods(keys, WHERE);
	updateMethod(keys, WHERE);

	const old = await findStandingOwned(keys, owner, id, clock.now(), WHERE);
	const scopes = old.scopes ?? [];
	const user = await authorizeOwned(
		context,
		settings,
		current,
		owner,
		scopes,
		WHERE,
	);

	const lifetimeMs =
		chosenMs !== undefined
			? chosenMs
			: old.expiresAt === null
				? null
				: old.expiresAt.getTime() - old.createdAt.getTime();
	const fresh = mintServiceKey(clock, {
		name: old.name,
		owner: { type: owner.type, id: owner.id },
		scopes,
		lifetimeMs,
		details: old.details,
	});
	await keys.insertApiKey(fresh.record);

	let replaced = old;
	await settleInsert(
		keys,
		clock,
		fresh.id,
		(async () => {
			await guardRoom(context, settings, keys, current, owner, old.id, user.id);
			replaced = await retire(keys, clock.now(), old, fresh.id, graceMs);
		})(),
		'a service key',
	);

	return {
		apiKey: toApiKey(settings.prefix, fresh.record),
		token: apiKeyToken(settings.prefix, fresh.id, fresh.secret),
		replaced: toApiKey(settings.prefix, replaced),
	};
}
