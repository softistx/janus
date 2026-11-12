const BASE64URL = /^[A-Za-z0-9_-]+$/;

/**
 * base64url to bytes. A value that is not base64url throws: it comes from a
 * store or from the core, never from the browser. Inside a verification the
 * throw becomes a `malformed` refusal; the options calls let it propagate.
 */
export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
	if (!BASE64URL.test(value)) {
		throw new TypeError('A stored or core-made value is not base64url');
	}
	return Uint8Array.from(Buffer.from(value, 'base64url'));
}
