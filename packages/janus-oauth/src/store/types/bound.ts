import type {
	OAuthBound,
	OAuthGrantSummary,
	OAuthPage,
	OAuthPageOptions,
} from './grants';

/** The store's optional bound-grant capability, part of `OAuthStore`. */
export interface OAuthBoundGrants {
	/**
	 * **Optional capability, `bound`.** Implementing it says the store keeps a
	 * grant's `bound`: `upsertGrant` stores it from `grant` on a new grant and
	 * sets it from `grant` on an existing one (removes it when `grant` has
	 * none), and every read answers it verbatim. A store without it is never
	 * handed a `bound`: `approve` refuses one with a `TypeError` instead.
	 *
	 * One page of the grants bound to `bound` (same `type` and `id`), standing
	 * or revoked, whatever the user or client, in id order (creation order).
	 * An empty page for an object without. A store that can hold unreadable
	 * authorization details marks such a grant (`OAuthGrantSummary`) rather
	 * than fail the page.
	 */
	listBoundGrants?(
		bound: OAuthBound,
		options?: OAuthPageOptions,
	): Promise<OAuthPage<OAuthGrantSummary>>;
}
