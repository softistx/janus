import type { ResolvedType } from '../config';
import { type Context, emailOf, phoneOf, writeUser } from '../context';
import { emit } from '../events';
import type { UserRecord } from '../port/types';
import type { UserRef, WriteOptions } from '../types';
import { emailChanged, fieldsPatch, phoneChanged } from './fields-patch';
import type { Input } from './flow-types';
import { assertCanMoveEmail, assertCanMovePhone } from './move-guards';

/**
 * `update`: the patch written over the stored fields — refused with
 * `EMAIL_CHANGE_NEEDS_PROOF` when it would move the e-mail of a user who holds
 * a second factor or a passkey, since `changeEmail` proves the new address,
 * and with `PHONE_CHANGE_NEEDS_PROOF` when it would set or move their phone —
 * `changePhone` proves the new number — then — when it changed
 * the e-mail — `user.emailChanged`, carrying the address the write replaced,
 * which nothing keeps once it landed, and the user's pending `changeEmail`
 * links spent; and, when it moved the phone number, the user's sign-in codes
 * spent, so a move back to the number cannot revive one sent to it.
 */
export async function update(
	context: Context,
	type: ResolvedType,
	user: UserRef,
	patch: Input,
	options: WriteOptions | undefined,
	where: string,
): Promise<UserRecord> {
	// The record the write replaced, read in its callback — which writeUser
	// always calls, once, before it writes under that record's version — so
	// the e-mail compared is the one this write changed.
	const seen: { replaced: UserRecord | null } = { replaced: null };
	const written = await writeUser(
		context,
		user,
		type,
		options,
		where,
		async (record) => {
			seen.replaced = record;
			const patched = await fieldsPatch(type, record, patch, where);
			// Refused before any write: a new address is unproved, and its
			// first proof drops the factor and the passkeys.
			// Clearing the e-mail leaves nothing unproved to prove.
			const next = emailOf(type, patched.fields);
			if (next !== null && emailChanged(type, record.fields, patched.fields)) {
				await assertCanMoveEmail(
					context,
					type,
					record,
					emailOf(type, record.fields) !== null,
					where,
				);
			}
			// The same for a number set or moved; clearing it is allowed.
			if (
				phoneOf(type, patched.fields) !== null &&
				phoneChanged(type, record.fields, patched.fields)
			) {
				await assertCanMovePhone(context, type, record, where);
			}
			return patched;
		},
	);
	const { replaced } = seen;
	if (
		replaced !== null &&
		emailChanged(type, replaced.fields, written.fields)
	) {
		// A pending changeEmail link was asked from the address just left:
		// spent, so a move back to that address cannot revive it. The event is
		// sent from a `finally`, so an outage there still reports the write.
		try {
			await context.store.tokens.spendUserTokens(
				written.id,
				'changeEmail',
				context.clock.now(),
			);
		} finally {
			await emit(context, 'user.emailChanged', written, written.updatedAt, {
				formerEmail: emailOf(type, replaced.fields),
			});
		}
	}
	if (
		replaced !== null &&
		phoneChanged(type, replaced.fields, written.fields)
	) {
		// One live code per user: the e-mailed one goes too, as on a request.
		// The event is sent from a `finally`, so an outage there still reports
		// the write.
		try {
			await context.store.tokens.spendUserTokens(
				written.id,
				'signInCode',
				context.clock.now(),
			);
		} finally {
			await emit(context, 'user.phoneChanged', written, written.updatedAt, {
				formerPhone: phoneOf(type, replaced.fields),
			});
		}
	}
	return written;
}
