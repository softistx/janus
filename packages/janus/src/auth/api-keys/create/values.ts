/** What `create`, `createService` and `rotateOwned` read from a request: a name and a lifetime, refused when they do not fit. */

import { ApiKeyInvalidError } from '../../../errors/janus-error';
import { isStorable } from '../../../stores/storable';
import { parseDuration } from '../../../time/duration';
import type { Settings } from './checks';

const NAME_MAX = 100;
const CREATE = 'apiKeys.create';

export function checkName(name: unknown, where: string = CREATE): string {
	const trimmed = typeof name === 'string' ? name.trim() : '';
	if (trimmed.length < 1 || trimmed.length > NAME_MAX || !isStorable(trimmed)) {
		throw new ApiKeyInvalidError(
			`${where}: name must be 1 to ${NAME_MAX} characters once trimmed`,
			{ field: 'name' },
		);
	}
	return trimmed;
}

export function checkLifetime(
	settings: Settings,
	lifetime: unknown,
	where: string = CREATE,
): number {
	// Read from a request: refused, never thrown as a TypeError, when it is no
	// duration at all.
	const shaped =
		typeof lifetime === 'number'
			? Number.isFinite(lifetime) && lifetime > 0
			: typeof lifetime === 'string' &&
				/^\d+(?:\.\d+)?(?:ms|s|m|h|d)$/.test(lifetime) &&
				Number.parseFloat(lifetime) > 0;
	const ms = shaped ? parseDuration(lifetime as number, where) : Number.NaN;
	if (!settings.lifetimesMs.includes(ms)) {
		throw new ApiKeyInvalidError(
			`${where}: lifetime is not one of the configured lifetimes`,
			{ field: 'lifetime' },
		);
	}
	return ms;
}
