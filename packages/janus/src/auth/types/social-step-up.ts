/**
 * The per-request step-up types of `social.start` / `social.link` and what
 * `social.complete` echoes back.
 */

/**
 * A per-request step-up for `social.start` / `social.link`: what to ask the
 * provider for beyond a plain sign-in, at least one of the two. The provider
 * must set `supportsStepUp`, else `start` throws a `TypeError`.
 *
 * `acrValues` are the authentication context classes wanted (`acr_values`),
 * best first; the identity must come back with one of them. `maxAge` is how
 * old, in seconds (0 to 2 592 000), the user's last active authentication at
 * the provider may be (`max_age`), with a 60 s tolerance either way, so `0`
 * means roughly "just now".
 */
export type SocialStepUp =
	| {
			readonly acrValues: readonly string[];
			readonly maxAge?: number;
	  }
	| {
			readonly acrValues?: readonly string[];
			readonly maxAge: number;
	  };

/**
 * What a flow that asked for a step-up and got it carries: what was asked
 * (`acrValues`, `maxAge`, `null` for a part not asked) and what the provider
 * reported (`acr`, `authTime`, `null` when it reported none and none was
 * needed). `authTime` is unchecked unless `maxAge` was asked, and `acr`
 * unless `acrValues` was. **A plain flow answers `stepUp: null`**: an application that needs
 * the step-up checks `result.stepUp !== null` itself, since a flow cookie
 * from a plain `start` completes at the same callback.
 */
export interface SocialStepUpProof {
	readonly acrValues: readonly string[] | null;
	readonly maxAge: number | null;
	readonly acr: string | null;
	readonly authTime: Date | null;
}
