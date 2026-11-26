/** The checks of `apiKeys.rotateOwned` that need the creator and the owner's keys: the application's say, then the limit. */

import { ApiKeyRefusedError } from '../../errors/janus-error';
import type { ApiKeyBound, ApiKeyStore } from '../port/types';
import type { Settings } from './create/checks';
import { limitReached } from './create/service-checks';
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
