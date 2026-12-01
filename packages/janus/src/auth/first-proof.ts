/**
 * The first proof of an e-mail by a sign-in code or a sign-in link — or of a
 * phone number, by a code sent to it: the address reached an inbox (or a
 * phone) no one had proved before, so whatever was set on the account before
 * that proof is not its holder's to keep.
 *
 * Anybody can sign up with somebody else's e-mail and a password of their
 * own. Enrolling a factor or a passkey is refused until the e-mail is proved,
 * so a factor only stands here on data stored before that rule, or enrolled
 * through a store write; `update` refuses to move the e-mail of a user who
 * holds a factor or a passkey (`EMAIL_CHANGE_NEEDS_PROOF`), so a factor enrolled
 * while the e-mail was proved is not left beside a new, unproved address —
 * `changeEmail` proves it. Without this, the real
 * holder signing in by e-mail later would verify the address and leave that
 * password, that factor and their sessions working: locked out by a factor
 * they never set, or signed in beside someone who still holds the account.
 * So the write that proves the address also drops the password, the avatar
 * and the second factor with its recovery codes, and every session is
 * revoked before the new one opens: the same ending as `resetPassword.confirm`, which
 * proves the address too, plus the factor it keeps.
 */

import type { ResolvedType } from './config';
import { type Context, writeUser } from './context';
import {
	announceFirstProof,
	type FirstProofDrops,
	removeSquatterPasskeys,
} from './first-proof.events';
import { endWhatTheSquatterOpened } from './first-proof.sweep';
import { otherChannelPatch, phoneAnchors } from './phone/channels';
import type { UserRecord } from './port/types';
import { isActive } from './second-factor/factor';

/**
 * Proves `user`'s e-mail, never proved before, under the version read — an
 * address changed since is not the one proved: a `VERSION_CONFLICT` then.
 * Drops the password, the avatar and the second factor — active or waiting,
 * and its recovery codes with it — in the same write, and revokes every session and
 * spends what the password opened — reset links and second-factor
 * challenges — and what a session of theirs left waiting — an e-mail change,
 * a link flow, a passkey registration, a step-up — **both before the write
 * and after it**.
 *
 * Before, so an outage there leaves the e-mail unproved and the owner's next
 * code or link runs this again; after, so a sign-in landing in between is
 * ended too. An outage after the write is the one that leaves a session live.
 * `options.revokeFirst: false` skips the sweep before the write (a provider's
 * proof, `social.unverifiedHolder`): a `VERSION_CONFLICT` then revokes
 * nothing. `options.onWritten` is called once the write landed.
 *
 * `user.emailVerified` is sent, then `user.passwordChanged` when a password
 * was dropped, `user.secondFactorDisabled` when an active factor was and
 * `user.avatarRemoved` (with `formerAvatarId`) when an avatar was —
 * the rule of `secondFactor.disable` — from a `finally`, so an outage ending
 * the sessions still reports the write, which a retry would not make again.
 */
export async function proveFirstEmail(
	context: Context,
	type: ResolvedType,
	user: UserRecord,
	where: string,
	options: {
		readonly revokeFirst?: boolean;
		readonly onWritten?: () => void;
	} = {},
): Promise<UserRecord> {
	return proveFirst(context, type, user, where, 'email', options);
}

/**
 * Proves `user`'s phone number, never proved before, as
 * {@link proveFirstEmail} proves an e-mail: the same write drops the
 * password, the avatar and the second factor, the same sweeps run before and
 * after it, and `user.phoneVerified` is sent where the e-mail's sends
 * `user.emailVerified`. The e-mail's own proof is left as it was.
 */
export async function proveFirstPhone(
	context: Context,
	type: ResolvedType,
	user: UserRecord,
	where: string,
): Promise<UserRecord> {
	return proveFirst(context, type, user, where, 'phone', {});
}

interface FirstProofOptions {
	readonly revokeFirst?: boolean;
	readonly onWritten?: () => void;
}

/**
 * The versioned write of the proof: the channel's `...VerifiedAt`, and the
 * password, second factor and avatar dropped. Returns the written record and
 * what the write dropped, read from the record it saw.
 */
async function writeFirstProof(
	context: Context,
	type: ResolvedType,
	user: UserRecord,
	where: string,
	channel: 'email' | 'phone',
): Promise<{ proved: UserRecord; drops: FirstProofDrops }> {
	let drops: FirstProofDrops = {
		password: false,
		secondFactor: false,
		formerAvatarId: null,
	};
	const proved = await writeUser(
		context,
		user.id,
		type,
		{ ifVersion: user.version },
		where,
		async (record, now) => {
			const other = await otherChannelPatch(type, record, channel, where);
			drops = {
				password: record.password !== null,
				secondFactor: isActive(record.secondFactor),
				formerAvatarId: record.avatar?.id ?? null,
			};
			return {
				...other,
				...(channel === 'email'
					? { emailVerifiedAt: now }
					: { phoneVerifiedAt: now }),
				...(drops.password ? { password: null } : {}),
				...(record.secondFactor === null ? {} : { secondFactor: null }),
				...(drops.formerAvatarId === null ? {} : { avatar: null }),
			};
		},
	);
	return { proved, drops };
}

async function proveFirst(
	context: Context,
	type: ResolvedType,
	user: UserRecord,
	where: string,
	channel: 'email' | 'phone',
	options: FirstProofOptions,
): Promise<UserRecord> {
	// A phone proved on a phone-first account anchors it: the e-mail beside
	// it is a channel to prove, not a takeover to purge.
	if (channel === 'email' && phoneAnchors(type, user)) {
		return proveBesideAnchor(context, type, user, where, options);
	}
	// `revokeFirst: false` (a provider's proof, `social.unverifiedHolder`): the
	// versioned write comes first, so a `VERSION_CONFLICT` (the owner proved
	// the address meanwhile) revokes nothing of theirs.
	if (options.revokeFirst !== false) {
		await endWhatTheSquatterOpened(context, user);
	}
	const { proved, drops } = await writeFirstProof(
		context,
		type,
		user,
		where,
		channel,
	);
	options.onWritten?.();
	try {
		// Whoever signed up with this address and not its inbox is signed
		// out, and a sign-in they left waiting on its second factor cannot
		// be finished, before the new session opens.
		await endWhatTheSquatterOpened(context, proved);
	} finally {
		await announceFirstProof(context, channel, proved, drops);
		await removeSquatterPasskeys(context, proved);
	}
	return proved;
}

/**
 * Proves the e-mail of an account its phone anchors: the stamp alone, under
 * the version read. The password, the factor and the sessions are the
 * holder's — the phone's proof already settled who that is.
 */
async function proveBesideAnchor(
	context: Context,
	type: ResolvedType,
	user: UserRecord,
	where: string,
	options: FirstProofOptions,
): Promise<UserRecord> {
	const proved = await writeUser(
		context,
		user.id,
		type,
		{ ifVersion: user.version },
		where,
		(_record, now) => ({ emailVerifiedAt: now }),
	);
	options.onWritten?.();
	await announceFirstProof(context, 'email', proved, {
		password: false,
		secondFactor: false,
		formerAvatarId: null,
	});
	return proved;
}
