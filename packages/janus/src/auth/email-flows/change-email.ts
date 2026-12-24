/**
 * Changing a user's e-mail: send a token to the NEW address, then redeem it
 * to move the user there — verified, since the link reached its inbox.
 */

import { UserInactiveError } from '../../errors/janus-error';
import type { Id } from '../../ids/id';
import type { At } from '../at';
import type { ResolvedType } from '../config';
import {
	type AnyUser,
	type Context,
	emailOf,
	getRecord,
	idOf,
	refId,
	toUser,
	writeUser,
} from '../context';
import { spendEmailSignIns } from '../email-sign-up-tokens';
import { emit } from '../events';
import { countMailByAddress, countMailByUser } from '../mail-requests';
import type { UserRecord } from '../port/types';
import type { ChangeEmailApi, ChangeEmailOptions } from '../types';
import { emailChanged, fieldsPatch } from '../users/fields-patch';
import {
	issueChangeEmailToken,
	newAddressOf,
	redeemChangeEmailToken,
	refuseMoved,
} from './change-email-token';

const inactive = (type: ResolvedType, user: UserRecord, where: string) =>
	new UserInactiveError(`${where}: the user is inactive`, {
		userId: user.id,
		userType: type.name,
	});

/** `changeEmail` of one user type: `send` to the new address, then `confirm`. */
export function changeEmailFlows(
	context: Context,
	type: ResolvedType,
	at: At,
): ChangeEmailApi<AnyUser>['changeEmail'] {
	return {
		async send(user, email) {
			const where = at('changeEmail.send');
			const record = await getRecord(context, idOf(user), type.name, where);
			if (!record.active) throw inactive(type, record, where);
			// Validated first — a USER_INVALID spends nothing — then the user is
			// counted, then the address, all before anything is issued. The user
			// first: an account past its own count spends no address's, so one
			// account can exhaust at most one address per window. An address
			// other people exhausted costs the asking user one of their own.
			const address = await newAddressOf(type, record, email, where);
			await countMailByUser(context, type, 'changeEmail', record.id, where);
			await countMailByAddress(
				context,
				type,
				'changeEmail',
				address,
				where,
				record.id,
			);
			return issueChangeEmailToken(context, type, record, address);
		},

		confirm: (secret, options) =>
			confirmChange(context, type, secret, at('changeEmail.confirm'), options),
	};
}

/**
 * Redeems a change's token: the write, then the events it earned. `asked` is
 * the type whose `confirm` was called, or null for the root's, where the
 * user's own type answers. With `options.user`, only that user's token
 * confirms: another's is `TOKEN_UNKNOWN`, not spent, and nothing is written.
 *
 * The user's sign-in codes and links are spent before the address is written,
 * so a move back cannot revive one. The change token is spent by then, since
 * spending it is what verifies it: a spend of the others that fails leaves
 * the e-mail where it was, and the user asks for a new change link.
 */
export async function confirmChange(
	context: Context,
	asked: ResolvedType | null,
	secret: string,
	where: string,
	options?: ChangeEmailOptions,
): Promise<AnyUser> {
	const { token, user, type } = await redeemChangeEmailToken(
		context,
		asked,
		secret,
		where,
		boundId(options),
	);
	if (!user.active) throw inactive(type, user, where);

	// The record the write replaced, read in its callback, as `update` does.
	const seen: { replaced: UserRecord | null } = { replaced: null };
	const written = await writeUser(
		context,
		user.id,
		type,
		undefined,
		where,
		async (record, now) => {
			// Checked again on the record written, as for verifyEmail.
			if (!record.active) throw inactive(type, record, where);
			refuseMoved(type, record, token, secret, where);
			seen.replaced = record;
			const patch = await fieldsPatch(
				type,
				record,
				{ [type.email]: token.address },
				where,
			);
			// Verified by the link that reached the new address. `send` refuses
			// the current address and an `update` spends the link, so the address
			// always moves here; the test is a guard, not a path.
			const moving = emailChanged(type, record.fields, patch.fields);
			// Last, once nothing above can refuse: the write comes next.
			if (moving) await spendEmailSignIns(context, [record.id]);
			const proved = record.emailVerifiedAt === null || moving;
			return proved ? { ...patch, emailVerifiedAt: now } : patch;
		},
	);
	const { replaced } = seen;
	const moved =
		replaced !== null && emailChanged(type, replaced.fields, written.fields);
	if (replaced !== null && moved) {
		await emit(context, 'user.emailChanged', written, written.updatedAt, {
			formerEmail: emailOf(type, replaced.fields),
		});
	}
	if (moved || replaced?.emailVerifiedAt === null) {
		await emit(context, 'user.emailVerified', written, written.updatedAt);
	}
	return toUser(context, written);
}

/**
 * The id `options.user` binds the confirmation to, `undefined` when it is
 * absent. A reference naming no user binds to an id no token has, so the
 * store answers it unknown; the store is not asked to read it as "any".
 */
function boundId(options: ChangeEmailOptions | undefined): Id | undefined {
	// A `user` key present but empty (`{ user: session?.user }` with no session)
	// binds to nobody: it never falls back to an unbound confirmation.
	if (options === undefined || !('user' in options)) return undefined;
	return refId(options.user);
}
