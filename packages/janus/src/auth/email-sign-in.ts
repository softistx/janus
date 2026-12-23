/**
 * What the two sign-ins by e-mail share — a code typed back
 * (`sign-in-code.ts`) and a link followed (`magic-link.ts`): who may be sent
 * one, which ones stay live (`signInCode.live`, `magicLink.live`), and how a
 * redeemed one ends — the e-mail proved, then the same session or
 * second-factor challenge a password opens. What creates the user of an
 * address that signs up is beside it (`email-sign-up.ts`).
 */

import { UserInactiveError } from '../errors/janus-error';
import { isStorable } from '../stores/storable';
import { normalizeEmail, type ResolvedType } from './config';
import { type AnyUser, type Context, holderOfEmail } from './context';
import { counterKey, keyed } from './counter-key';
import { type DeviceHint, reportNewDevice } from './devices';
import { proveFirstEmail } from './first-proof';
import { refuseStale } from './one-time';
import type { TokenKind, TokenRecord, UserRecord } from './port/types';
import { hashSecret } from './secrets';
import type { SignInResult } from './types';

/** What a sign-in answers once the user proved who they are: `secondFactor.finish`. */
export type Finish = (
	record: UserRecord,
	where: string,
	device: DeviceHint,
	/** What the sign-in proved, as `SessionRecord.amr`; none when omitted. */
	amr?: readonly string[],
	/**
	 * `satisfied: true` when the sign-in's first proof already counts as the
	 * second factor (a provider that opted in and reported a multi-factor
	 * `amr`): an active factor is not challenged.
	 */
	options?: {
		readonly satisfied?: boolean;
		/** When the proof was made, when before now: a proof made elsewhere. */
		readonly authenticatedAt?: Date;
	},
) => Promise<SignInResult<AnyUser>>;

/**
 * The user of this type holding `email`, when they may be sent a sign-in:
 * `null` for nobody, and for an inactive user — the same answer, so the
 * caller cannot tell them apart either.
 */
export async function signInHolder(
	context: Context,
	type: ResolvedType,
	email: string,
): Promise<UserRecord | null> {
	const record = await holderOfEmail(context, type, email);
	return record === null || !record.active ? null : record;
}

/** The two e-mailed sign-ins, each named as its token's kind. */
export type EmailKind = 'signInCode' | 'magicLink';

/** What the sign-up key is derived for. Renamed, every sign-up code and link in flight would stop working. */
const SIGN_UP = 'janus/email/sign-up/v1';

/**
 * Who a sign-up code or link is issued to before its user exists: a keyed hash
 * of the type and the address — the same for every request of either flow, and
 * never a user id, so no other flow finds a user by it.
 */
export function emailSignUpHolder(
	context: Context,
	type: ResolvedType,
	email: string,
): string {
	return keyed(counterKey(context, SIGN_UP), [
		type.name,
		normalizeEmail(email),
	]);
}

/** What a code or a link is issued to: a holder, or an address that signs up. */
export interface EmailRecipient {
	/** The holder's id, or {@link emailSignUpHolder} for nobody yet. */
	readonly userId: string;
	/** Where it is sent. */
	readonly address: string;
	/** `null` for an address nobody holds. */
	readonly record: UserRecord | null;
}

/** An address a sign-up may mail: one `@` between two parts, no space, 254 characters at most. */
const isSendable = (address: string): boolean =>
	address.length <= 254 &&
	/^[^\s@]+@[^\s@]+$/.test(address) &&
	isStorable(address);

/**
 * Who `email` may be sent `kind` as: its holder; or, when the type signs up by
 * `kind`, nobody yet; or `null` — an inactive holder included, either way.
 */
export async function emailRecipient(
	context: Context,
	type: ResolvedType,
	kind: EmailKind,
	email: string,
): Promise<EmailRecipient | null> {
	const record = await holderOfEmail(context, type, email);
	if (record !== null) {
		if (!record.active) return null;
		const address = String(record.fields[type.email]);
		return { userId: record.id, address, record };
	}
	if (type.emailSignUp[kind] === null) return null;
	const address = email.trim();
	if (!isSendable(address)) return null;
	const userId = emailSignUpHolder(context, type, address);
	return { userId, address, record: null };
}

/**
 * {@link keepOnlyLatest} under `live: 'latest'`, once `secret` is issued. For a
 * held address of a type that signs up, what was sent before the account
 * existed stops working too.
 */
export async function keepLatestSent(
	context: Context,
	type: ResolvedType,
	kind: EmailKind,
	recipient: EmailRecipient,
	secret: string,
): Promise<void> {
	if (liveOf(context, kind) !== 'latest') return;
	await keepOnlyLatest(context, recipient.userId, kind, secret);
	if (recipient.record === null || type.emailSignUp[kind] === null) return;
	await context.store.tokens.spendUserTokens(
		emailSignUpHolder(context, type, recipient.address),
		kind,
		context.clock.now(),
	);
}

/**
 * The answer of a confirmation: with `created` when the type signs up by
 * `kind`, as it is when it does not.
 */
export function withCreated(
	type: ResolvedType,
	kind: EmailKind,
	result: SignInResult<AnyUser>,
	created: boolean,
): SignInResult<AnyUser> & { readonly created?: boolean } {
	return type.emailSignUp[kind] === null ? result : { ...result, created };
}

const liveOf = (context: Context, kind: EmailKind) =>
	kind === 'signInCode'
		? context.config.signInCodeLive
		: context.config.magicLinkLive;

/**
 * `live: 'latest'`: spends every other unspent token of this kind the user
 * holds, sparing the one just issued. Issued first, spent after, so requests
 * that race leave at most one live — maybe none, and the visitor asks again —
 * never one each. Not called under `'all'`: see {@link spendTheOthers}.
 */
export async function keepOnlyLatest(
	context: Context,
	userId: string,
	kind: TokenKind,
	secret: string,
): Promise<void> {
	await context.store.tokens.spendUserTokens(
		userId,
		kind,
		context.clock.now(),
		hashSecret(secret),
	);
}

/**
 * `live: 'all'`: a sign-in went through, so the user's other pending tokens of
 * its kind end with it — called once its own is spent and nothing refuses it,
 * and before the session opens: an outage here opens none.
 */
export async function spendTheOthers(
	context: Context,
	userId: string,
	kind: EmailKind,
): Promise<void> {
	if (liveOf(context, kind) !== 'all') return;
	await context.store.tokens.spendUserTokens(userId, kind, context.clock.now());
}

/**
 * Ends a sign-in by e-mail whose token is spent: refuses an e-mail changed
 * since it was sent and an inactive user, proves the e-mail — it reached the
 * inbox — and finishes as a password would, reporting a new device.
 *
 * **An e-mail proved for the first time drops the password and the second
 * factor, and revokes every session** before the new one opens
 * (`./first-proof`): whoever signed up with the address without holding its
 * inbox keeps nothing, and the owner is asked for no factor they never set.
 * An e-mail already proved changes nothing. The proof is written under the
 * version read, so an address changed since is not the one proved: a
 * `VERSION_CONFLICT` then, with the token spent.
 */
export async function finishEmailSignIn(
	context: Context,
	type: ResolvedType,
	finish: Finish,
	signIn: {
		readonly user: UserRecord;
		readonly token: TokenRecord;
		readonly where: string;
		readonly noun: 'token' | 'code';
		readonly device: DeviceHint;
		/** The methods the sign-in proved (`./sessions/amr`). */
		readonly amr: readonly string[];
	},
): Promise<SignInResult<AnyUser>> {
	const { user, token, where, noun, device, amr } = signIn;
	refuseStale(type, user, token, where, noun);
	if (!user.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: user.id,
			userType: type.name,
		});
	}

	const proved =
		user.emailVerifiedAt !== null
			? user
			: await proveFirstEmail(context, type, user, where);
	const kind = noun === 'code' ? 'signInCode' : 'magicLink';
	await spendTheOthers(context, user.id, kind);
	// What was sent before the account existed is under the address, not the user.
	if (type.emailSignUp[kind] !== null) {
		const holder = emailSignUpHolder(context, type, token.address);
		await spendTheOthers(context, holder, kind);
	}
	const result = await finish(proved, where, device, amr);
	await reportNewDevice(context, result);
	return result;
}
