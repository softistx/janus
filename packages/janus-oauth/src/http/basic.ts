/** Reading `Authorization: Basic` client credentials (RFC 6749 §2.3.1, RFC 7617). */

import type { OAuthClientCredentials } from '../server/client-auth';
import { OAuthError } from '../server/errors';

const BASIC = /^Basic ([A-Za-z0-9+/\-_]+=*)$/i;

const malformed = () =>
	new OAuthError(
		'invalid_client',
		'the Authorization header must be HTTP Basic: base64(client_id:client_secret), each form-urlencoded',
	);

/** application/x-www-form-urlencoded decoding of one part (RFC 6749 §2.3.1): `+` is a space. */
function formDecode(part: string): string {
	try {
		return decodeURIComponent(part.replaceAll('+', ' '));
	} catch {
		throw malformed();
	}
}

/**
 * The credentials of a request's `Authorization: Basic` header, or `null`
 * when it carries no `Authorization` header. Any other scheme, or a Basic
 * header that cannot be read, is `invalid_client`: never ignored, since an
 * ignored credential would be taken for a public client.
 */
export function basicCredentials(
	request: Request,
): OAuthClientCredentials | null {
	const header = request.headers.get('authorization');
	if (header === null) return null;
	const match = BASIC.exec(header);
	if (match?.[1] === undefined) throw malformed();
	let decoded: string;
	try {
		const bytes = Uint8Array.from(
			atob(match[1].replaceAll('-', '+').replaceAll('_', '/')),
			(char) => char.charCodeAt(0),
		);
		decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		throw malformed();
	}
	const colon = decoded.indexOf(':');
	if (colon <= 0) throw malformed();
	return {
		clientId: formDecode(decoded.slice(0, colon)),
		clientSecret: formDecode(decoded.slice(colon + 1)),
	};
}
