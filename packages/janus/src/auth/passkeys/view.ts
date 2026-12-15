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
		// Absent for a passkey of the instance's own rpId, as on the record.
		...(record.rpId == null ? {} : { rpId: record.rpId }),
		createdAt: new Date(record.createdAt.getTime()),
		lastUsedAt:
			record.lastUsedAt === null ? null : new Date(record.lastUsedAt.getTime()),
	};
}
