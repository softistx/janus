/**
 * What a provider's reported `acr` / `amr` earn the session: the provider's
 * `federatedAmr` mapping, checked, and applied to the identity it answered.
 */

import type { FederatedAmr, SocialIdentity } from '../config';
import { AMR, mergeAmr } from '../sessions/amr';

/** The RFC 8176 methods a mapping may grant; `fed` is always recorded and not listed. */
const GRANTABLE: ReadonlySet<string> = new Set([
	'pwd',
	'otp',
	'hwk',
	'user',
	'mfa',
	'sms',
	'swk',
	'pin',
	'fpt',
	'face',
	'iris',
	'retina',
	'mca',
	'sc',
	'tel',
	'vbm',
	'geo',
	'kba',
	'rba',
	'wia',
]);

/** The most reported `amr` values the core reads. */
const MAX_REPORTED_AMR = 16;

/** Throws a `TypeError` unless `mapping` is a well-formed `federatedAmr`. */
export function checkFederatedAmr(mapping: unknown, at: string): void {
	if (mapping === undefined) return;
	const fail = (why: string) => new TypeError(`${at}: federatedAmr: ${why}`);
	if (mapping === null || typeof mapping !== 'object') {
		throw fail('must be { acr?: Record, amr?: Record }');
	}
	for (const [name, table] of Object.entries(mapping)) {
		if (name !== 'acr' && name !== 'amr') {
			throw fail('an unknown key: acr and amr only');
		}
		if (table === null || typeof table !== 'object' || Array.isArray(table)) {
			throw fail(`${name} must map each upstream value to an array of methods`);
		}
		for (const methods of Object.values(table)) {
			if (
				!Array.isArray(methods) ||
				methods.length === 0 ||
				methods.some((m) => typeof m !== 'string' || !GRANTABLE.has(m))
			) {
				throw fail(
					`${name}: every entry must be a non-empty array of RFC 8176 methods (${[...GRANTABLE].join(', ')})`,
				);
			}
		}
	}
}

/** The methods of `granted` this core may record: strings of RFC 8176 only. */
function grantable(granted: unknown): string[] {
	return Array.isArray(granted)
		? granted.filter(
				(m): m is string => typeof m === 'string' && GRANTABLE.has(m),
			)
		: [];
}

const own = (table: unknown, key: string): unknown =>
	table !== null && typeof table === 'object' && Object.hasOwn(table, key)
		? (table as Record<string, unknown>)[key]
		: undefined;

/**
 * The session's methods after a social sign-in: `fed`, plus what the provider's
 * mapping grants for the `acr` / `amr` it reported. **With no mapping, only
 * `fed`.** A reported `amr` that is not an array of strings is ignored, and
 * only own entries of the mapping count, filtered to RFC 8176 at the point of use.
 */
export function federatedMethods(
	mapping: FederatedAmr | undefined,
	identity: Pick<SocialIdentity, 'acr' | 'amr'>,
): string[] {
	let methods: string[] = [...AMR.social];
	if (mapping === undefined || mapping === null) return methods;
	const { acr, amr } = identity;
	const byAcr = own(mapping, 'acr');
	const byAmr = own(mapping, 'amr');
	if (typeof acr === 'string') {
		methods = mergeAmr(methods, grantable(own(byAcr, acr)));
	}
	if (Array.isArray(amr)) {
		for (const value of amr.slice(0, MAX_REPORTED_AMR)) {
			if (typeof value === 'string') {
				methods = mergeAmr(methods, grantable(own(byAmr, value)));
			}
		}
	}
	return methods;
}

/** Throws a `TypeError` unless `value` is absent or a boolean. */
export function checkSatisfies(value: unknown, at: string): void {
	if (value !== undefined && typeof value !== 'boolean') {
		throw new TypeError(`${at}: satisfiesSecondFactor must be a boolean`);
	}
}
