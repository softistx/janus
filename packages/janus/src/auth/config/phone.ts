/**
 * A phone number as `janus` keeps it: E.164, the international form — a `+`,
 * then 8 to 15 digits, the first not a zero. No national form is read: which
 * country a `06…` belongs to is the application's to know.
 */

/** E.164, as stored, looked up and sent to. */
const E164 = /^\+[1-9]\d{7,14}$/;

/** What a person types between digits: spaces, hyphens, dots, parentheses. */
const SEPARATORS = /[\s().-]/gu;

/**
 * The number in E.164, or `null` when it is not one: separators stripped and
 * a leading `00` read as `+`, then exactly {@link E164}.
 */
export function normalizePhone(value: string): string | null {
	const compact = value.replace(SEPARATORS, '');
	const international = compact.startsWith('00')
		? `+${compact.slice(2)}`
		: compact;
	return E164.test(international) ? international : null;
}

/**
 * Whether a token's address is a phone number: a sign-in code sent to a
 * phone and one sent to an e-mail share their kind, and this is how each
 * flow knows its own. An e-mail always holds an `@`; E.164 never does.
 */
export const isPhoneAddress = (address: string): boolean => E164.test(address);

/** Why a phone number is refused, as a {@link UserInvalidError} issue says it. */
export const NOT_E164 = 'is not a phone number in international form (E.164)';
