import type { LiveTokens } from './live-tokens';

/** Whether signing in with an e-mailed link is offered, and which links stay live. */
export interface MagicLinkConfig {
	/** `true` when absent. */
	readonly enabled?: boolean;
	/**
	 * `'latest'` when absent: a request spends the links sent before, so only
	 * the last one works. `'all'`: a request spends nothing, and the first link
	 * followed spends the rest. Set apart from `signInCode.live`.
	 */
	readonly live?: LiveTokens;
}
