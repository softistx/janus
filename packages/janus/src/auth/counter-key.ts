/**
 * The key that names a count of attempts stored under no user — the
 * passwords tried at a login (`sign-in-attempts.ts`), the e-mails asked for
 * an address (`mail-requests.ts`) — and the keyed hashes made with it.
 *
 * Derived from the sealing keys when `secondFactor` is configured; without
 * them it is a fixed one, and the hash only keeps the login or the address
 * out of plain sight — safe because a `secondFactor` token is redeemed only
 * by the second factor's flows, which do not exist without the keys (a
 * first-factor passkey sign-in does not use this hash for a secret).
 *
 * It also names the holder of a sign-up code or link, before its user exists:
 * a phone's (`phone/request.ts`, `signUpHolder`) and an e-mail's
 * (`email-sign-up-tokens.ts`, `emailSignUpHolder`): a public function of the type and
 * the number or address when the key is the fixed one. That is safe because
 * the name is no secret — a code is checked against the challenge only the
 * visitor holds, and a link is its own secret — and a confirmation signs up
 * under it only for a token issued to it, which is never a user id the core
 * mints.
 */

import type { Context } from './context';
import { derivedKey, keyedHash } from './derived-keys';

/**
 * The key `purpose` names its counts with. Renamed, a purpose's every count
 * in progress would start over.
 */
export function counterKey(context: Context, purpose: string): Buffer {
	const sealer = context.config.secondFactor?.sealer;
	// The first key is always held: resolveSealer names it from the keys.
	return sealer === undefined
		? Buffer.from(purpose)
		: (derivedKey(sealer, purpose) as Buffer);
}

/** A keyed hash of `parts`, base64url: a name, never a secret. */
export const keyed = (key: Buffer, parts: readonly string[]): string =>
	keyedHash(key, parts).toString('base64url');
