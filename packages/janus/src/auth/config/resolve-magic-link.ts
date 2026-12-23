/** Resolves `magicLink`: on unless `enabled` is `false`; a malformed value is refused rather than left on. */

import type { MagicLinkConfig } from './magic-link-config';

export function resolveMagicLink(
	config: MagicLinkConfig | undefined,
	where: string,
): boolean {
	if (config === undefined) return true;
	if (typeof config !== 'object' || config === null) {
		throw new TypeError(
			`${where}: magicLink must be an object — { enabled, live }`,
		);
	}
	const enabled = config.enabled === undefined ? true : config.enabled;
	if (typeof enabled !== 'boolean') {
		throw new TypeError(`${where}: magicLink.enabled must be a boolean`);
	}
	return enabled;
}
