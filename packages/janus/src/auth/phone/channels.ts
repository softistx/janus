/**
 * The two channels of a user type with both an e-mail and a phone, at the
 * first proof of one of them (owner decision D7, softistx/janus#1063).
 *
 * - The other channel absent or unproved: the first proof purges as it
 *   always did (`first-proof.ts`), and the same write removes the other
 *   channel's unproved identifier when the schema lets it go — a squatter's
 *   number, or somebody's number a squatter put beside their own e-mail.
 * - The other channel proved: a first proof of the **phone** is refused and
 *   the account keeps everything; its unproved number is detached when the
 *   schema lets it go, so the number's holder can have an account of their
 *   own (`detachUnprovedPhone`). A first proof of the **e-mail** wins
 *   instead: the e-mail is the password login and required, so refusing it
 *   would lock its holder out for good — it purges, and removes (or
 *   unproves) the phone.
 *
 * A type with one channel is untouched by all of this.
 */

import { PhoneChangeNeedsProofError } from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import {
	type Context,
	emailOf,
	loginsOf,
	nameKeyOf,
	phoneOf,
	writeUser,
} from '../context';
import type { JsonObject, UserPatch, UserRecord } from '../port/types';

/**
 * The fields without `field`, when the schema still accepts them, or
 * `null`: a required field cannot be removed.
 */
async function withoutField(
	type: ResolvedType,
	fields: JsonObject,
	field: string,
	where: string,
): Promise<Omit<UserPatch, 'updatedAt'> | null> {
	const { [field]: _removed, ...rest } = fields;
	const result = await type.schema['~standard'].validate(rest);
	if (result.issues !== undefined) return null;
	// Written as `update` writes fields: the schema's output, its logins, its
	// name key and the schema version it was validated against.
	const kept = result.value as JsonObject;
	return {
		fields: kept,
		logins: loginsOf(type, kept, where),
		nameKey: nameKeyOf(type, kept),
		schemaVersion: type.schemaVersion,
	};
}

/**
 * What the first proof of `channel` writes beside its own proof: the other
 * channel's identifier removed (or, for a phone that must stay, unproved)
 * when that channel is unproved — or, for the e-mail, whatever the phone's
 * state. Nothing on a type with one channel.
 */
export async function otherChannelPatch(
	type: ResolvedType,
	record: UserRecord,
	channel: 'email' | 'phone',
	where: string,
): Promise<Omit<UserPatch, 'updatedAt'>> {
	if (type.phone === null || emailOf(type, record.fields) === null) return {};
	if (channel === 'email') {
		if (phoneOf(type, record.fields) === null) return {};
		const removed = await withoutField(
			type,
			record.fields,
			type.phone.field,
			where,
		);
		return { phoneVerifiedAt: null, ...(removed ?? {}) };
	}
	// The e-mail is required wherever it is a channel: it stays, unproved.
	return {};
}

/**
 * Whether the first proof of the phone must be refused: the type has an
 * e-mail, and somebody proved it on this account.
 */
export const emailAnchors = (type: ResolvedType, record: UserRecord): boolean =>
	emailOf(type, record.fields) !== null && record.emailVerifiedAt !== null;

/**
 * Detaches the unproved number from an account whose e-mail is proved —
 * when the schema lets the field go — and refuses the sign-in with
 * `PHONE_CHANGE_NEEDS_PROOF`. Nothing else of the account is written.
 */
export async function detachUnprovedPhone(
	context: Context,
	type: ResolvedType,
	record: UserRecord,
	where: string,
): Promise<never> {
	const field = type.phone?.field ?? '';
	const removed = await withoutField(type, record.fields, field, where);
	if (removed !== null) {
		await writeUser(
			context,
			record.id,
			type,
			{ ifVersion: record.version },
			where,
			() => removed,
		);
	}
	throw new PhoneChangeNeedsProofError(
		`${where}: the account's e-mail is proved and its phone number is not — the number is proved from the account with changePhone, never by signing in with it${removed === null ? '' : '; it was detached from the account'}`,
		{ userId: record.id, userType: type.name },
	);
}
