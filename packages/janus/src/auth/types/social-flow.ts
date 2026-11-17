/** What a social flow's start answers, and what a linked account is: the small records `social.ts` builds on. */

/** One linked social account, as application code sees it. */
export interface SocialLink {
	/** The application's name for the provider (`'google'`). */
	readonly provider: string;
	/** The provider's identifier of the account. Keep it out of logs and events. */
	readonly accountId: string;
	/** The e-mail the provider reported when the account was linked, or `null`. */
	readonly email: string | null;
	readonly linkedAt: Date;
}

/**
 * A flow begun: send the visitor to `url`, with the flow kept until the
 * callback. **`flow` is a secret** like a session token: it goes in
 * `setCookie`'s `HttpOnly` cookie (or, behind a BFF, in one of its own) and
 * comes back to `social.complete`; never in a URL or a log.
 */
export interface SocialFlowStart {
	/** The provider's authorization URL. */
	readonly url: string;
	/** The flow's secret and contents: the flow cookie's value. */
	readonly flow: string;
	/** When the flow lapses (`tokens.socialFlow`, ten minutes by default). */
	readonly expiresAt: Date;
	/** The flow cookie as a `Set-Cookie` value: `HttpOnly`, `SameSite=Lax`. */
	readonly setCookie: string;
}
