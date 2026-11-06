/** A stored passkey as the application sees it: without the public key or the counter. */

import type { PasskeyRecord } from '../port/types';
import type { Passkey } from '../types';

export function toPasskey(record: PasskeyRecord): Passkey {
	return {
		credentialId: record.credentialId,
		userId: record.userId,
		name: record.name,
		transports: [...record.transports],
		aaguid: record.aaguid,
		backupEligible: record.backupEligible,
		backedUp: record.backedUp,
		createdAt: new Date(record.createdAt.getTime()),
		lastUsedAt:
			record.lastUsedAt === null ? null : new Date(record.lastUsedAt.getTime()),
	};
}
