/** E-mail domains as connections store and look them up: lowercase, punycode. */

import { domainToASCII } from 'node:url';

/**
 * The lowercase ASCII form of a domain, or `null` when it is not a plain
 * domain name (empty, an address, a URL, a wildcard, a single label).
 */
export function normalizeDomain(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().toLowerCase().replace(/\.$/, '');
	if (trimmed === '' || /[\s@/:*?#\\]/.test(trimmed)) return null;
	const ascii = domainToASCII(trimmed);
	if (ascii === '' || !ascii.includes('.')) return null;
	return ascii;
}
