import { codeAt, fromBase32, stepAt } from '../auth/totp';

/**
 * The code an authenticator app shows for a base32 secret at a moment: RFC
 * 6238, HMAC-SHA-1, six digits, a thirty-second step. For tests that enroll a
 * second factor and then confirm with a code; `at` defaults to now, and a
 * test that passes `fixedClock` to `janus()` passes `clock.now()`.
 *
 * The secret is what `secondFactor.enroll` answers (spaces, padding and case
 * are ignored, as an authenticator app does); anything that is not base32,
 * or an invalid `at`, throws a `TypeError` naming `totpCode`.
 */
export function totpCode(secret: string, at: Date = new Date()): string {
	if (!(at instanceof Date) || Number.isNaN(at.getTime())) {
		throw new TypeError('totpCode: at is not a valid Date');
	}
	const clean = secret.replace(/[\s=]/g, '').toUpperCase();
	let key: Buffer;
	try {
		key = fromBase32(clean);
	} catch {
		throw new TypeError('totpCode: the secret is not base32');
	}
	return codeAt(key, stepAt(at));
}
