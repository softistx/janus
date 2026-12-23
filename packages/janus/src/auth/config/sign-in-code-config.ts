import type { LiveTokens } from './live-tokens';

/**
 * Signing in with a code, e-mailed (`signInCode`) or sent to a phone
 * (`phoneCode`): the two share one kind of token, and one setting.
 */
export interface SignInCodeConfig {
	/**
	 * `'latest'` when absent: a request spends every code the user holds, so
	 * only the last one sent works — whoever asked for it. `'all'`: a request
	 * spends nothing, so two requests at once, or a stranger's, cancel no code;
	 * each works with its own challenge and its own five attempts, and the
	 * first one confirmed spends the rest. The mail throttle bounds how many
	 * are live at once: with `mail.throttle: false`, nothing does.
	 */
	readonly live?: LiveTokens;
}
