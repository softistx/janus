/** Resolves `passkeys`: the relying party, the verifier and the freshness window, each refused at wiring when it cannot work. */

import { parseDuration } from '../../time/duration';
import type { PasskeyRelyingParty } from '../passkeys/verifier';
import type { PasskeysConfig } from './passkeys-config';
import type { ResolvedConfig } from './resolved-config';

const USER_VERIFICATION = ['required', 'preferred', 'discouraged'] as const;
const VERIFIER_METHODS = [
	'registrationOptions',
	'verifyRegistration',
	'authenticationOptions',
	'verifyAuthentication',
] as const;
// A host: dot-separated labels, no scheme, port, path or wildcard.
const RP_ID =
	/^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;

export function resolvePasskeys(
	config: PasskeysConfig | undefined,
	secondFactorOn: boolean,
	where: string,
): ResolvedConfig['passkeys'] {
	if (config === undefined) return null;
	const at = `${where}: passkeys`;
	if (typeof config !== 'object' || config === null) {
		throw new TypeError(`${at} must be an object`);
	}
	// A first-factor passkey seals nothing: the sealing keys are the TOTP's.
	if (!secondFactorOn && config.firstFactor !== true) {
		throw new TypeError(
			`${at} needs secondFactor: a passkey is only registered beside an active TOTP — pass secondFactor: { issuer, keys }, or firstFactor: true to use passkeys alone`,
		);
	}
	if (typeof config.rpId !== 'string' || !RP_ID.test(config.rpId)) {
		throw new TypeError(
			`${at}.rpId must be the domain credentials are scoped to — a lowercase host such as "example.com", with no scheme, port or path`,
		);
	}
	if (typeof config.rpName !== 'string' || config.rpName.trim() === '') {
		throw new TypeError(
			`${at}.rpName must name your application — the browser shows it when it asks for a passkey`,
		);
	}
	const origins = resolveRelatedOrigins(
		config.relatedOrigins,
		resolveOrigins(config.origins, config.rpId, at),
		at,
	);
	const legacy = resolveLegacy(config, at);
	for (const method of VERIFIER_METHODS) {
		if (
			typeof (config.verifier as unknown as Record<string, unknown> | null)?.[
				method
			] !== 'function'
		) {
			throw new TypeError(
				`${at}.verifier must be a PasskeyVerifier — ${method} is missing (simpleWebAuthnVerifier() from @softistx/janus-passkeys is one)`,
			);
		}
	}
	const userVerification = config.userVerification ?? 'preferred';
	if (!USER_VERIFICATION.includes(userVerification)) {
		throw new TypeError(
			`${at}.userVerification must be "required", "preferred" or "discouraged"`,
		);
	}
	if (
		config.firstFactor !== undefined &&
		typeof config.firstFactor !== 'boolean'
	) {
		throw new TypeError(`${at}.firstFactor must be true or false`);
	}
	const maxPerUser = config.maxPerUser ?? 10;
	if (!Number.isInteger(maxPerUser) || maxPerUser < 1) {
		throw new TypeError(`${at}.maxPerUser must be a positive integer`);
	}
	return {
		rp: {
			rpId: config.rpId,
			rpName: config.rpName,
			origins,
			userVerification,
		},
		legacy: new Map(
			[...legacy].map(([rpId, legacyOrigins]) => [
				rpId,
				{
					rpId,
					rpName: config.rpName,
					origins: legacyOrigins,
					userVerification,
				},
			]),
		) as ReadonlyMap<string, PasskeyRelyingParty>,
		verifier: config.verifier,
		maxPerUser,
		firstFactor: config.firstFactor ?? false,
		freshWithinMs: parseDuration(
			config.freshWithin ?? '10m',
			`${at}.freshWithin`,
		),
	};
}

/**
 * `legacyRpIds`: each entry its own relying party. Its origins are checked
 * against **its** rpId and kept apart: they are never merged into the
 * instance's origins nor another entry's, so no list widens another.
 */
function resolveLegacy(
	config: PasskeysConfig,
	at: string,
): ReadonlyMap<string, readonly string[]> {
	const entries: unknown = config.legacyRpIds;
	const legacy = new Map<string, readonly string[]>();
	if (entries === undefined) return legacy;
	if (!Array.isArray(entries)) {
		throw new TypeError(
			`${at}.legacyRpIds must be a list of { rpId, origins } entries`,
		);
	}
	for (const [index, entry] of entries.entries()) {
		const here = `${at}.legacyRpIds[${index}]`;
		if (typeof entry !== 'object' || entry === null) {
			throw new TypeError(`${here} must be { rpId, origins, relatedOrigins? }`);
		}
		const { rpId, origins, relatedOrigins } = entry as Record<string, unknown>;
		if (typeof rpId !== 'string' || !RP_ID.test(rpId)) {
			throw new TypeError(
				`${here}.rpId must be a lowercase host such as "a.example.com", with no scheme, port or path`,
			);
		}
		if (rpId === config.rpId) {
			throw new TypeError(
				`${here}.rpId "${rpId}" is the instance's rpId — a legacy rpId is another one; the instance's own credentials need no entry`,
			);
		}
		if (legacy.has(rpId)) {
			throw new TypeError(`${here}.rpId "${rpId}" is listed twice`);
		}
		legacy.set(
			rpId,
			resolveRelatedOrigins(
				relatedOrigins,
				resolveOrigins(origins, rpId, here),
				here,
			),
		);
	}
	return legacy;
}

function resolveOrigins(
	origins: unknown,
	rpId: string,
	at: string,
): readonly string[] {
	if (!Array.isArray(origins) || origins.length === 0) {
		throw new TypeError(
			`${at}.origins must list at least one origin — the page the browser asks from, such as "https://app.example.com"`,
		);
	}
	return origins.map((origin: unknown) => {
		const url = parseOrigin(origin, `${at}.origins`);
		if (url.hostname !== rpId && !url.hostname.endsWith(`.${rpId}`)) {
			throw new TypeError(
				`${at}.origins: "${url.origin}" is not on rpId "${rpId}" — a credential is only usable from rpId or one of its subdomains; an origin on another host goes in ${at}.relatedOrigins (WebAuthn related origin requests, which also need /.well-known/webauthn on the rpId host)`,
			);
		}
		return url.origin;
	});
}

/** `relatedOrigins`: well-formed, secure origins on any host, merged after `origins`; duplicates collapse. */
function resolveRelatedOrigins(
	related: unknown,
	origins: readonly string[],
	at: string,
): readonly string[] {
	if (related === undefined) return origins;
	if (!Array.isArray(related)) {
		throw new TypeError(
			`${at}.relatedOrigins must be a list of origins such as ["https://app.example.org"]`,
		);
	}
	const merged = new Set(origins);
	for (const origin of related) {
		merged.add(parseOrigin(origin, `${at}.relatedOrigins`).origin);
	}
	return [...merged];
}

function parseOrigin(origin: unknown, at: string): URL {
	const url = typeof origin === 'string' ? URL.parse(origin) : null;
	if (url === null || url.origin !== origin) {
		throw new TypeError(
			`${at}: ${JSON.stringify(origin)} is not an origin — write scheme, host and port only, with no trailing slash or path`,
		);
	}
	// Browsers treat 127.0.0.1, localhost and every *.localhost host as
	// secure contexts, on any port.
	const local =
		url.protocol === 'http:' &&
		(url.hostname === 'localhost' ||
			url.hostname.endsWith('.localhost') ||
			url.hostname === '127.0.0.1');
	if (url.protocol !== 'https:' && !local) {
		throw new TypeError(
			`${at}: "${url.origin}" must be https — browsers only offer passkeys on a secure origin (http://localhost, http://*.localhost and http://127.0.0.1 are the exceptions)`,
		);
	}
	return url;
}
