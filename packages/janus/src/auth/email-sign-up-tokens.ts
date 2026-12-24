/**
 * The codes and links sent to an address before its user exists
 * (`signInCode.signUp`, `magicLink.signUp`): who they are issued to, and how
 * they end. No store lists a token by address, so this name is the only way
 * back to them. And how all of a holder's e-mailed sign-ins are spent.
 */

import { normalizeEmail, type ResolvedType } from './config';
import type { Context } from './context';
import { counterKey, keyed } from './counter-key';
import type { EmailKind } from './email-sign-in';
import { endEach } from './password-written';

/** The kinds of token an e-mailed sign-in is: a code and a link. */
const EMAIL_KINDS: readonly EmailKind[] = ['signInCode', 'magicLink'];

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

/**
 * Spends every unspent code and link issued to any of `holders`, a user's id
 * or {@link emailSignUpHolder}: every one is tried, then the first failure is
 * thrown. A user's phone codes are `signInCode` tokens, so they end too.
 * What a revoke does, and a move of the e-mail before it writes.
 */
export async function spendEmailSignIns(
	context: Context,
	holders: readonly string[],
): Promise<void> {
	const at = context.clock.now();
	await endEach(
		holders.flatMap((holder) =>
			EMAIL_KINDS.map(
				(kind) => () => context.store.tokens.spendUserTokens(holder, kind, at),
			),
		),
	);
}

/**
 * A code or a link signed `address` in: whatever was sent to it before its
 * user existed ends too, of both kinds and whatever `live` says. Called before
 * the session opens, so an outage here opens none. Nothing for a type that
 * signs up by neither.
 */
export async function spendSignUpTokens(
	context: Context,
	type: ResolvedType,
	address: string,
): Promise<void> {
	const { signInCode, magicLink } = type.emailSignUp;
	if (signInCode === null && magicLink === null) return;
	const holder = emailSignUpHolder(context, type, address);
	await spendEmailSignIns(context, [holder]);
}
