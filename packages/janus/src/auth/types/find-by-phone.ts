/**
 * What a user type with a `phone` answers besides: finding its user by the
 * number, for the operator's tooling, without spending a code.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

/**
 * Finding a user by their phone number — the lookup an operator's script
 * needs, which `phoneCode.request` would answer only by issuing the holder a
 * code and cancelling the one they had.
 */
export interface FindByPhoneApi<U> {
	/**
	 * The user of this type holding this number, or `null`. The number is
	 * normalised as `phoneCode` normalises it — separators stripped, a leading
	 * `00` read as `+`, E.164 — so `+237 600 000 001` finds `+237600000001`.
	 * An inactive user is answered too, as by `find`.
	 *
	 * **An account-existence oracle: never expose it to an anonymous
	 * client.** It is a server-side read. It counts nothing in the throttle,
	 * issues no code, spends none and writes nothing.
	 *
	 * A value that is no number — not a string, or in no international form —
	 * is nobody's: `null`, without asking the store. Rejects with
	 * `STORE_FAILED` only.
	 */
	findByPhone(phone: string): Promise<U | null>;
}
