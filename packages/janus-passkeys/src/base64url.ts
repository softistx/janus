/** base64url to bytes. `Buffer` ignores bad characters, so the caller's own checks come first. */
export function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
	return Uint8Array.from(Buffer.from(value, 'base64url'));
}
