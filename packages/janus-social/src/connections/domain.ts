/** E-mail domains as connections store and look them up: lowercase, punycode. */

import { domainToASCII } from 'node:url';

const MAX_DOMAIN = 253;
const MAX_LABEL = 63;

function wellFormed(domain: string): boolean {
	if (domain.length > MAX_DOMAIN || !domain.includes('.')) return false;
	const labels = domain.split('.');
	for (const label of labels) {
		if (label === '' || label.length > MAX_LABEL) return false;
		if (!/^[a-z0-9-]+$/.test(label)) return false;
		if (label.startsWith('-') || label.endsWith('-')) return false;
	}
	// An all-numeric last label is an IP literal, not a mail domain.
	return !/^[0-9]+$/.test(labels[labels.length - 1] ?? '');
}

/**
 * The lowercase ASCII form of a domain, or `null` when it is not a plain
 * domain name (empty, an address, a URL, a wildcard, a single label, an empty
 * or over-long label, a label outside `a-z`, `0-9` and `-` or with an edge `-`, a `%`, an IP literal). One
 * trailing dot is dropped; two are refused.
 */
export function normalizeDomain(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().toLowerCase();
	if (trimmed === '' || /[\s@/:*?#%\\]/.test(trimmed)) return null;
	const ascii = domainToASCII(trimmed).replace(/\.$/, '');
	return wellFormed(ascii) ? ascii : null;
}

/**
 * The normalised domain of an e-mail address, or `null`: it must hold no
 * whitespace, one `@`, a non-empty local part and a domain `normalizeDomain`
 * accepts. The one parser of `forEmail` and of the claim mapping.
 */
export function domainOfEmail(address: string): string | null {
	if (/\s/.test(address)) return null;
	const at = address.indexOf('@');
	if (at < 1 || at !== address.lastIndexOf('@')) return null;
	return normalizeDomain(address.slice(at + 1));
}
