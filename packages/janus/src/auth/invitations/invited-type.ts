/** Which user type an invitation is for: asked at `issue`, read back from the record afterwards. */

import { InvitationInvalidError } from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import type { Context } from '../context';
import type { InvitationRecord } from '../port/types';
import type { AnyTypeApi } from '../users/any-type-api';

/** The flows and configuration of one of the invitation user types, by name. */
export type InvitedType = (name: string) => {
	readonly api: AnyTypeApi;
	readonly type: ResolvedType;
};

type Settings = NonNullable<Context['config']['invitations']>;

/**
 * The user type `issue` was asked for. Absent, it is the only one configured;
 * with several, absent or unlisted is `INVITATION_INVALID` on `type`.
 */
export function issuedType(
	where: string,
	settings: Settings,
	value: unknown,
): string {
	if (value === undefined && settings.types.length === 1) {
		return settings.types[0];
	}
	if (typeof value === 'string' && settings.types.includes(value)) return value;
	throw new InvitationInvalidError(
		`${where}: type must be one of ${settings.types.map((name) => `"${name}"`).join(', ')}`,
		{ field: 'type' },
	);
}

/** The type a record is for: the one stored, or the first listed for a record stored without one. */
export function typeOfRecord(
	settings: Settings,
	record: Pick<InvitationRecord, 'type'>,
): string {
	return record.type ?? settings.types[0];
}

/** The record's type when it is still configured, else `null`: such an invitation is listed but cannot be previewed or accepted. */
export function configuredType(
	settings: Settings,
	record: Pick<InvitationRecord, 'type'>,
): string | null {
	const type = typeOfRecord(settings, record);
	return settings.types.includes(type) ? type : null;
}
