/** `signInCode.live` and `magicLink.live`, checked at wiring. */

import type { LiveTokens } from './live-tokens';
import type { SignInCodeConfig } from './sign-in-code-config';

/** `'latest'` when absent; anything but `'latest'` or `'all'` refused. */
export function resolveLive(
	value: LiveTokens | undefined,
	key: 'signInCode.live' | 'magicLink.live',
	where: string,
): LiveTokens {
	if (value === undefined) return 'latest';
	if (value !== 'latest' && value !== 'all') {
		throw new TypeError(`${where}: ${key} must be 'latest' or 'all'`);
	}
	return value;
}

export function resolveSignInCodeLive(
	config: SignInCodeConfig | undefined,
	where: string,
): LiveTokens {
	if (config === undefined) return 'latest';
	if (typeof config !== 'object' || config === null) {
		throw new TypeError(`${where}: signInCode must be an object — { live }`);
	}
	return resolveLive(config.live, 'signInCode.live', where);
}
