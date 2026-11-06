/**
 * Whether bytes are a DER ECDSA signature: a SEQUENCE of two INTEGERs, each
 * within the curve's `componentLength`, and nothing after. The library unwraps an EC2 signature with an ASN.1 parser
 * that throws on anything else, and the signature is the browser's.
 */
export function isDerEcdsaSignature(
	bytes: Uint8Array,
	componentLength: number,
): boolean {
	let at = 0;
	const byte = () => bytes[at++] ?? -1;
	const length = (): number => {
		const first = byte();
		if (first < 0x80) return first;
		if (first === 0x81) return byte();
		return -1;
	};
	const integer = (): boolean => {
		if (byte() !== 0x02) return false;
		const size = length();
		if (size < 1) return false;
		const start = at;
		at += size;
		if (at > bytes.length) return false;
		// The library's own bound: at most the curve's length, or one more
		// when that byte is a leading 0 before a high bit.
		return (
			size <= componentLength ||
			(size === componentLength + 1 &&
				bytes[start] === 0 &&
				((bytes[start + 1] ?? 0) & 0x80) === 0x80)
		);
	};
	if (byte() !== 0x30) return false;
	const body = length();
	if (body < 0 || at + body !== bytes.length) return false;
	return integer() && integer() && at === bytes.length;
}
