/**
 * The address a code or a link may sign up: one mailbox, spelled one way. An
 * address nobody holds is whatever the caller typed, and the mail limit counts
 * by it: `a<victim@…>`, `victim@…,x` and their like would each have a count of
 * their own and reach one inbox.
 */

import { normalizeEmail, type ResolvedType } from './config';
import type { JsonObject } from './port/types';

/**
 * What a mailer may read as a list, a display name, a comment, a route or
 * another spelling: whitespace, control and invisible characters, the
 * specials of an address, and the ideographic full stop.
 */
const OTHERWISE_READ =
	/[\s\p{C}\p{Default_Ignorable_Code_Point}<>(),;:"[\]\\\u3002]/u;

/** One `@` between a local part and a domain of whole labels, 254 characters at most. */
function isOneMailbox(address: string): boolean {
	if (address.length > 254 || OTHERWISE_READ.test(address)) return false;
	// A full-width or otherwise compatible spelling is the same domain to a mailer.
	if (address !== address.normalize('NFKC')) return false;
	const [local, domain, ...more] = address.split('@');
	if (local === '' || domain === undefined || more.length > 0) return false;
	return domain.split('.').every((label) => label !== '');
}

/** Whether `fields` still hold `address`, the one a sign-up proves. */
export function keepsAddress(
	type: ResolvedType,
	fields: JsonObject,
	address: string,
): boolean {
	const kept = fields[type.email];
	return (
		typeof kept === 'string' && normalizeEmail(kept) === normalizeEmail(address)
	);
}

/**
 * Whether `address`, already normalised, may be mailed a sign-up: one mailbox,
 * and one the type's schema accepts, and keeps, as a user's only field. A
 * schema that needs more than the e-mail therefore mails nothing.
 */
export async function maySignUp(
	type: ResolvedType,
	address: string,
): Promise<boolean> {
	if (!isOneMailbox(address)) return false;
	const input = { [type.email]: address };
	const result = await type.schema['~standard'].validate(input);
	return (
		result.issues === undefined &&
		keepsAddress(type, result.value as JsonObject, address)
	);
}
