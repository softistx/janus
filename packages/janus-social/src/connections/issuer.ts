/** The issuer of a connection: an https URL held exactly as written. */

import { requireHttps } from '../check-options';

const WHERE = 'checkConnection';

/** Pushes a problem unless `issuer` is an https URL with no query, fragment, credentials, empty, `.` or `..` segment, and a lowercase scheme and host. */
export function checkIssuer(problems: string[], issuer: unknown): void {
	try {
		const url = requireHttps(WHERE, 'issuer', issuer);
		if (url.search !== '' || url.hash !== '' || url.username !== '') {
			throw new TypeError(
				`${WHERE}: "issuer" must have no query, fragment or credentials`,
			);
		}
		const text = issuer as string;
		const host = url.host;
		if (!text.startsWith(`https://${host}`)) {
			throw new TypeError(
				`${WHERE}: "issuer" must be written with a lowercase https scheme and host`,
			);
		}
		// The raw text: `URL` would already have resolved a `..` away.
		const rest = text.slice('https://'.length);
		const slash = rest.indexOf('/');
		const segments = slash < 0 ? [] : rest.slice(slash).split('/').slice(1);
		const last = segments.length - 1;
		const bad = segments.some(
			(segment, index) =>
				segment === '.' ||
				segment === '..' ||
				(segment === '' && index !== last),
		);
		if (bad) {
			throw new TypeError(
				`${WHERE}: "issuer" must have no empty, "." or ".." path segment`,
			);
		}
	} catch (error) {
		problems.push(error instanceof Error ? error.message : String(error));
	}
}
