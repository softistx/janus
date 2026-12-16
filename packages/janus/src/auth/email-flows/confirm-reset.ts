/**
 * Redeeming a reset token: sets the password, proves the e-mail, signs the user
 * out everywhere — for one type's `confirm`, and for the root's, where the
 * user's type is only known once the token is spent.
 */

import type { Id } from '../../ids/id';
import { keysRevoked } from '../api-keys/events';
import type { ResolvedType } from '../config';
import {
	type AnyUser,
	type Context,
	checkPassword,
	passwordRule,
	requireHasher,
	toUser,
	writeUser,
} from '../context';
import { emit } from '../events';
import { refuseStale, unknownOneTime } from '../one-time';
import { endEach, endWhatThePasswordOpened } from '../password-written';
import { otherChannelPatch } from '../phone/channels';
import type { ResetPasswordConfirmOptions } from '../types';
import { redeemEmailToken } from './email-token';
import { inspectReset } from './inspect-reset';

/**
 * The type whose password rule is the strictest among those with a password,
 * or null when none has one. A password type with no e-mail counts too: the
 * root cannot tell, and such a user can never be reset, but its rule still
 * applies at the root. The first declared wins a tie.
 */
function strictestType(context: Context): ResolvedType | null {
	let strictest: ResolvedType | null = null;
	let longest = 0;
	for (const type of context.config.types.values()) {
		if (type.password === null) continue;
		if (strictest === null || type.password.minLength > longest) {
			strictest = type;
			longest = type.password.minLength;
		}
	}
	return strictest;
}

/**
 * Redeems a reset token: sets the password, proves the e-mail, signs out
 * everywhere. `asked` is the type whose `confirm` was called, or null for the
 * root's: the password must then meet the strictest `minLength` of the types
 * with a password, before the token is spent, and the user's own type answers
 * after.
 */
export async function confirmReset(
	context: Context,
	asked: ResolvedType | null,
	secret: string,
	password: string,
	where: string,
	options?: ResetPasswordConfirmOptions<AnyUser>,
): Promise<AnyUser> {
	const before = options?.beforeConfirm;
	if (before !== undefined && typeof before !== 'function') {
		throw new TypeError(`${where}: options.beforeConfirm must be a function`);
	}
	// Checked before the token is spent: a password refused for its
	// length must not cost the visitor their link. At the root the type is
	// only known after the spend, so the strictest rule stands in for it.
	const gate = asked ?? strictestType(context);
	if (asked !== null) passwordRule(asked, where);
	if (gate !== null) checkPassword(gate, password, where);
	// No type with a password at the root: nothing can be reset, the spend
	// below answers it, and no hasher is needed (or wired) for that.
	const hash =
		gate === null ? '' : await requireHasher(context, where).hash(password);

	// The policy hook, with nothing written: the token is read, not spent. A
	// token that is not usable skips it and is refused below as ever.
	let hookRan = false;
	if (before !== undefined) {
		const found = await inspectReset(context, asked, secret, where);
		if (found !== null) {
			await before(toUser(context, found.user));
			hookRan = true;
		}
	}

	const { token, user, type } = await redeemEmailToken(
		context,
		asked,
		'resetPassword',
		secret,
		where,
	);
	// A type with no password has no reset: its users are as good as unknown.
	if (asked === null) {
		if (type.password === null) throw unknownOneTime(where, 'token');
		checkPassword(type, password, where);
	}
	// Fail closed: the read found nothing usable but the spend did (a stale
	// read, a lagging replica). The hook still runs, before the write; only
	// the link is lost.
	if (before !== undefined && !hookRan) await before(toUser(context, user));
	let newlyVerified = false;
	const written = await writeUser(
		context,
		user.id,
		type,
		undefined,
		where,
		async (record, now) => {
			// Checked again on the record written, as for verifyEmail.
			refuseStale(type, record, token, where, 'token');
			newlyVerified = record.emailVerifiedAt === null;
			return {
				// A first proof of the e-mail settles the phone too (`phone/channels.ts`).
				...(newlyVerified
					? await otherChannelPatch(type, record, 'email', where)
					: {}),
				password: { hash, updatedAt: now },
				// The link reached the inbox: that proves the e-mail.
				...(record.emailVerifiedAt === null ? { emailVerifiedAt: now } : {}),
			};
		},
	);
	try {
		await endWhatTheResetEnds(context, written, newlyVerified);
	} finally {
		// Reported even when an outage interrupts the steps above:
		// the link is spent, so a retry is refused and could not.
		await emit(context, 'user.passwordReset', written, written.updatedAt);
		if (newlyVerified) {
			await emit(context, 'user.emailVerified', written, written.updatedAt);
		}
	}
	return toUser(context, written);
}

/**
 * What a reset ends, each whatever the others do (the link is spent, so a
 * retry is refused and could not make up for one an outage skipped). Whoever
 * had the old password is signed out first, so no session of it can make a
 * key after the keys are revoked; the keys follow — always when the link
 * proved the e-mail (whoever signed up with the address may have made keys
 * with a password that was not the inbox holder's), else when
 * `revokeOnPasswordReset` says so. A sign-in left waiting on its second factor
 * cannot be finished, and no other link replaces the password again.
 */
async function endWhatTheResetEnds(
	context: Context,
	written: { readonly id: Id; readonly type: string },
	newlyVerified: boolean,
): Promise<void> {
	await endEach([
		() =>
			context.store.sessions.revokeUserSessions(
				written.id,
				context.clock.now(),
			),
		async () => {
			if (newlyVerified || context.config.apiKeys?.revokeOnPasswordReset) {
				const at = context.clock.now();
				const count = await context.apiKeys?.revokeUserApiKeys(written.id, at);
				await keysRevoked(context, written, at, count ?? 0);
			}
		},
		() => endWhatThePasswordOpened(context, written.id),
	]);
}
