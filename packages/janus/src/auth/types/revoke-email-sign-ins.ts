/**
 * What a user type with an e-mail answers besides: ending what its address was
 * sent to sign in with.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

/** Spending an address's sign-in codes and magic links. */
export interface RevokeEmailSignInsApi {
	/**
	 * Spends every unspent sign-in code and magic link of this e-mail: those
	 * sent to the user of this type holding it, and those sent before anybody
	 * held it (`signInCode.signUp`, `magicLink.signUp`). For when the address
	 * must stop signing in with what it already has: access withdrawn, an
	 * account deactivated or deleted.
	 *
	 * The address is normalised as a request normalises it. The answer is the
	 * same, nothing, for a user's address, an inactive user's, nobody's and one
	 * `signUp` refuses.
	 *
	 * **It ends what is stored when it runs.** A request in flight may write a
	 * code or link after it, so stop the address first (`setActive`, your
	 * `signUp`), and call it again before letting it back. A confirmation that
	 * already spent its token finishes: no session and no second-factor
	 * challenge is ended here. The user's phone codes are `signInCode` tokens,
	 * and end too.
	 *
	 * Rejects with `STORE_FAILED` only: some may then be left, so call again.
	 */
	revokeEmailSignIns(email: string): Promise<void>;
}
