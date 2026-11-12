/** Resolves `apiKeys`: the token prefix, the lifetimes and the limits, each refused at wiring when it cannot work. */

import { type Duration, parseDuration } from '../../time/duration';
import type { ApiKeysConfig } from './api-keys-config';
import type { ResolvedConfig, ResolvedType } from './resolved-config';

const PREFIX = /^[a-z][a-z0-9]{0,15}_$/;
const DAY_MS = 86_400_000;

export function resolveApiKeys(
	config: ApiKeysConfig | undefined,
	types: ReadonlyMap<string, ResolvedType>,
	where: string,
): ResolvedConfig['apiKeys'] {
	if (config === undefined) return null;
	const at = `${where}: apiKeys`;
	if (typeof config !== 'object' || config === null) {
		throw new TypeError(`${at} must be an object`);
	}

	if (typeof config.prefix !== 'string' || !PREFIX.test(config.prefix)) {
		throw new TypeError(
			`${at}.prefix must be lowercase letters and digits, starting with a letter, at most 16 characters, ending in "_" — for example "sl_"`,
		);
	}

	if (!Array.isArray(config.lifetimes) || config.lifetimes.length === 0) {
		throw new TypeError(
			`${at}.lifetimes must list at least one lifetime: there is no default and no key without an expiry`,
		);
	}
	const lifetimesMs = (config.lifetimes as readonly Duration[]).map((value) => {
		const ms = parseDuration(value, `${at}.lifetimes`);
		if (ms < DAY_MS) {
			throw new TypeError(
				`${at}.lifetimes: "${String(value)}" is under one day; a key lives at least "1d"`,
			);
		}
		return ms;
	});

	const maxActive = config.maxActive ?? 10;
	if (!Number.isInteger(maxActive) || maxActive < 1 || maxActive > 100) {
		throw new TypeError(`${at}.maxActive must be an integer from 1 to 100`);
	}

	const revokeOnPasswordReset = config.revokeOnPasswordReset ?? true;
	if (typeof revokeOnPasswordReset !== 'boolean') {
		throw new TypeError(`${at}.revokeOnPasswordReset must be a boolean`);
	}

	return {
		prefix: config.prefix,
		lifetimesMs,
		maxActive,
		freshWithinMs: parseDuration(
			config.freshWithin ?? '10m',
			`${at}.freshWithin`,
		),
		lastUsedEveryMs: parseDuration(
			config.lastUsedEvery ?? '1h',
			`${at}.lastUsedEvery`,
		),
		types: allowedTypes(config.types, types, at),
		revokeOnPasswordReset,
	};
}

function allowedTypes(
	listed: readonly string[] | undefined,
	types: ReadonlyMap<string, ResolvedType>,
	at: string,
): ReadonlySet<string> {
	if (listed === undefined) return new Set(types.keys());
	if (!Array.isArray(listed) || listed.length === 0) {
		throw new TypeError(
			`${at}.types must list at least one user type, or be left out for every type`,
		);
	}
	for (const name of listed) {
		if (!types.has(name)) {
			throw new TypeError(
				`${at}.types: "${String(name)}" is not a user type of this instance`,
			);
		}
	}
	return new Set(listed);
}
