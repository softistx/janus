import { UserInactiveError } from '../../errors/janus-error';
import { normalizePhone, type ResolvedType } from '../config';
import { phoneOf } from '../context';
import type { UserRecord } from '../port/types';
import { fieldsPatch } from '../users/fields-patch';
import { phoneOfType } from './request';

/**
 * What `changePhone.confirm` writes over the record it finds, `null` for
 * nothing: the number proved (a proved number stays as it is), only the
 * stamp (a set but unproved number), or the number itself, with the stamp.
 * Refused when the user went inactive since the session was read.
 */
export async function proofPatch(
	type: ResolvedType,
	record: UserRecord,
	address: string,
	now: Date,
	where: string,
) {
	if (!record.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: record.id,
			userType: type.name,
		});
	}
	const held = phoneOf(type, record.fields);
	const same = held !== null && normalizePhone(held) === address;
	if (same && record.phoneVerifiedAt !== undefined) return null;
	if (same) return { phoneVerifiedAt: now };
	const patch = await fieldsPatch(
		type,
		record,
		{ [phoneOfType(type, where).field]: address },
		where,
	);
	return { ...patch, phoneVerifiedAt: now };
}
