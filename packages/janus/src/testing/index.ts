import { codeAt, fromBase32, stepAt } from '../auth/totp';

/**
 * The code an authenticator app shows for a base32 secret at a moment: RFC
 * 6238, HMAC-SHA-1, six digits, a thirty-second step. For tests that enroll a
 * second factor and then confirm with a code; `at` defaults to now, and a
 * test that passes `fixedClock` to `janus()` passes `clock.now()`.
 *
 * The secret is what `secondFactor.enroll` answers (spaces, padding and case
 * are ignored, as an authenticator app does); anything that is not base32
 * throws a `TypeError`.
 */
export function totpCode(secret: string, at: Date = new Date()): string {
	const clean = secret.replace(/[\s=]/g, '').toUpperCase();
	return codeAt(fromBase32(clean), stepAt(at));
}
