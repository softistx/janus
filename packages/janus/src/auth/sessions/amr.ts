/**
 * The RFC 8176 authentication methods a session records (`SessionRecord.amr`),
 * and the one place that says which sign-in or step-up proves which.
 *
 * | Proof | `amr` |
 * | --- | --- |
 * | password | `pwd` |
 * | e-mailed code, magic link | `otp` |
 * | passkey (user verified) | `hwk`, `user` |
 * | app code (TOTP) as a second factor or step-up | `otp`, `mfa` |
 * | recovery code as a second factor | `otp`, `mfa` |
 * | passkey as a second factor or step-up | `hwk`, `user`, `mfa` |
 * | social provider | `fed` |
 * | `signInProven` (the application's own proof) | none |
 *
 * A second factor adds its methods to the first factor's, plus `mfa`.
 */

import type { Session } from '../types/session';

/** The methods each proof records. */
export const AMR = {
	password: ['pwd'],
	oneTimeCode: ['otp'],
	passkey: ['hwk', 'user'],
	appCode: ['otp', 'mfa'],
	recoveryCode: ['otp', 'mfa'],
	passkeySecondFactor: ['hwk', 'user', 'mfa'],
	social: ['fed'],
} as const satisfies Record<string, readonly string[]>;

/** `a` then `b`, each value once. */
export function mergeAmr(
	a: readonly string[] | undefined,
	b: readonly string[],
): string[] {
	return [...new Set([...(a ?? []), ...b])];
}

/**
 * Whether a session proved more than one factor: `mfa` was recorded, or a
 * user-verified passkey (`hwk` with `user`) was.
 */
export function isMultiFactor(session: Pick<Session, 'amr'>): boolean {
	const { amr } = session;
	return amr.includes('mfa') || (amr.includes('hwk') && amr.includes('user'));
}

/** A first factor's methods as a second-factor challenge stores them: space-separated. */
export const packAmr = (amr: readonly string[]): string => amr.join(' ');

/** What {@link packAmr} wrote; `''` is none. */
export const unpackAmr = (packed: string): string[] =>
	packed === '' ? [] : packed.split(' ');
