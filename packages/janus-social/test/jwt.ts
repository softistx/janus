/** The one JWT signer and base64url writer the specs share. */

/** Base64url of a string or of raw bytes (a signature). */
export function b64url(input: string | ArrayBuffer): string {
	return Buffer.from(
		typeof input === 'string' ? input : new Uint8Array(input),
	).toString('base64url');
}

/** Base64url of `value` written as JSON: a header or a claim set. */
export const b64json = (value: unknown): string =>
	b64url(JSON.stringify(value));

/** A JWT whose `header` and `claims` are written as given, signed by `key` with `params`. */
export async function signWith(
	key: CryptoKey,
	params: AlgorithmIdentifier | EcdsaParams,
	header: Record<string, unknown>,
	claims: Record<string, unknown>,
): Promise<string> {
	const head = b64json(header);
	const body = b64json(claims);
	const signature = await crypto.subtle.sign(
		params,
		key,
		new TextEncoder().encode(`${head}.${body}`),
	);
	return `${head}.${body}.${b64url(signature)}`;
}
