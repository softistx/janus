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
	const listed = config.lifetimes as readonly (Duration | 'never')[];
	const never = listed.includes('never');
	const service = resolveService(config.service, never, at);
	const lifetimesMs = listed
		.filter((value): value is Duration => value !== 'never')
		.map((value) => {
			const ms = parseDuration(value, `${at}.lifetimes`);
			if (ms < DAY_MS) {
				throw new TypeError(
					`${at}.lifetimes: "${String(value)}" is under one day; a key lives at least "1d"`,
				);
			}
			return ms;
		});
	if (lifetimesMs.length === 0 && !never) {
		throw new TypeError(`${at}.lifetimes must list at least one lifetime`);
	}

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
		never,
		service,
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

function resolveService(
	service: ApiKeysConfig['service'],
	never: boolean,
	at: string,
): NonNullable<ResolvedConfig['apiKeys']>['service'] {
	if (service === undefined) {
		if (never) {
			throw new TypeError(
				`${at}.lifetimes lists "never", which only service keys take: add ${at}.service`,
			);
		}
		return null;
	}
	if (typeof service !== 'object' || service === null) {
		throw new TypeError(`${at}.service must be an object`);
	}
	if (typeof service.authorize !== 'function') {
		throw new TypeError(
			`${at}.service.authorize must be a function: it decides who may make a service key`,
		);
	}
	if (
		service.authorizeSystem !== undefined &&
		typeof service.authorizeSystem !== 'function'
	) {
		throw new TypeError(
			`${at}.service.authorizeSystem must be a function: it decides which system callers may make a service key`,
		);
	}
	const maxActive = service.maxActive ?? 10;
	if (!Number.isInteger(maxActive) || maxActive < 1 || maxActive > 100) {
		throw new TypeError(
			`${at}.service.maxActive must be an integer from 1 to 100`,
		);
	}
	const maxGraceMs = parseDuration(
		service.maxGrace ?? '7d',
		`${at}.service.maxGrace`,
	);
	return {
		authorize: service.authorize,
		...(service.authorizeSystem === undefined
			? {}
			: { authorizeSystem: service.authorizeSystem }),
		maxActive,
		maxGraceMs,
	};
}
