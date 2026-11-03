/** Reading a request body under a byte cap, as the RFCs name its format. */

import { readCapped } from '../registration/body';
import { OAuthError, type OAuthErrorCode } from '../server/errors';

/** 16 KiB: a token, revocation or registration request is a few hundred bytes. */
const MAX_BYTES = 16 * 1024;

async function text(request: Request, code: OAuthErrorCode): Promise<string> {
	const refuse = (description: string) => new OAuthError(code, description);
	const carrier = new Response(request.body, { headers: request.headers });
	let read: string | null;
	try {
		read = await readCapped(carrier, MAX_BYTES);
	} catch {
		throw refuse('the body is not valid UTF-8');
	}
	if (read === null) throw refuse('the body is too large');
	return read;
}

function mediaType(request: Request): string {
	return (request.headers.get('content-type') ?? '')
		.split(';')[0]
		?.trim()
		.toLowerCase() as string;
}

/** A form body (RFC 6749 §3.2): `application/x-www-form-urlencoded`, nothing else. */
export async function readForm(request: Request): Promise<URLSearchParams> {
	if (mediaType(request) !== 'application/x-www-form-urlencoded') {
		throw new OAuthError(
			'invalid_request',
			'the body must be application/x-www-form-urlencoded',
		);
	}
	return new URLSearchParams(await text(request, 'invalid_request'));
}

/** A JSON body (RFC 7591 §3.1): `application/json`, parsed. */
export async function readJson(request: Request): Promise<unknown> {
	if (mediaType(request) !== 'application/json') {
		throw new OAuthError(
			'invalid_client_metadata',
			'the body must be application/json',
		);
	}
	const raw = await text(request, 'invalid_client_metadata');
	try {
		return JSON.parse(raw);
	} catch {
		throw new OAuthError(
			'invalid_client_metadata',
			'the body is not valid JSON',
		);
	}
}
