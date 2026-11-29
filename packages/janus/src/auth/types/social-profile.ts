/** The provider's profile claims, as `social.complete` and the `user.socialLinked` event hand them on. */

/**
 * What the provider reported about the person, **as data and never as a
 * trust signal**: a user-supplied claim, kept only when it passes a check.
 * Each field is absent when the provider sent none or it failed its check.
 *
 * The core fetches nothing and stores nothing from it: an application that
 * wants the picture as the user's avatar downloads it into its own storage and
 * calls `avatar.set`.
 */
export interface SocialProfileClaims {
	/** The display name, non-blank, at most 256 characters. */
	readonly name?: string;
	/**
	 * An absolute `https:` URL of at most 2048 characters. Any other scheme, a
	 * relative URL or a longer value is dropped. It names a remote image the
	 * core never fetched: treat it as untrusted input.
	 */
	readonly picture?: string;
}
