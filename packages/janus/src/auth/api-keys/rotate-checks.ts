/** The checks of `apiKeys.rotateOwned` that need the creator and the owner's keys: the application's say, then the limit. */

import {
	ApiKeyInvalidError,
	ApiKeyRefusedError,
} from '../../errors/janus-error';
import type { ApiKeyBound, ApiKeyRecord, ApiKeyStore } from '../port/types';
import type { Settings } from './create/checks';
import {
	checkServiceExpiry,
	limitReached,
	type ServiceExpiry,
} from './create/service-checks';
import { countOwnedStanding } from './owned';

export async function checkRotation(
	keys: ApiKeyStore,
	service: Pick<NonNullable<Settings['service']>, 'authorize' | 'maxActive'>,
	rotation: {
		readonly user: { readonly id: string; readonly type: string };
		readonly bound: ApiKeyBound;
		readonly scopes: readonly string[];
		readonly now: Date;
		readonly oldId: string;
		readonly where: string;
	},
): Promise<void> {
	const { user, bound, scopes, where } = rotation;
	const authorized = await service.authorize({
		user: { id: user.id, type: user.type },
		owner: bound,
		scopes,
	});
	if (!authorized) {
		throw new ApiKeyRefusedError(
			`${where}: the application refused this service key`,
			{ userId: user.id },
		);
	}
	// The key being replaced does not count: a full owner can still rotate.
	const held = await countOwnedStanding(
		keys,
		bound,
		rotation.now,
		service.maxActive,
		where,
		rotation.oldId,
	);
	if (held >= service.maxActive) throw limitReached(service.maxActive, where);
}

/** What a rotation's input says about the new key's end: given and checked before any read, or `null` to keep the old key's. */
export function checkRotateInput(
	settings: Settings,
	now: Date,
	input: Parameters<typeof checkServiceExpiry>[1],
	where: string,
): ServiceExpiry | null {
	return checkServiceExpiry(settings, input, now, where);
}

/** The expiry of the new key: the one given, else the old key's own. */
export function rotatedExpiry(
	settings: Settings,
	given: ServiceExpiry | null,
	old: ApiKeyRecord,
	where: string,
): ServiceExpiry {
	if (given !== null) return given;
	if (old.expiresAt !== null) return { at: old.expiresAt };
	if (!settings.never) {
		throw new ApiKeyInvalidError(
			`${where}: the old key never expires and apiKeys.lifetimes has no "never": give a lifetime or an expiresAt`,
			{ field: 'lifetime' },
		);
	}
	return { lifetimeMs: null };
}
