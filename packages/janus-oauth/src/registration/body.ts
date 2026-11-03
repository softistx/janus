/** Reading a response body under a byte cap. */

/** Reads at most `max` bytes; `null` when the body is longer. */
export async function readCapped(
	response: Response,
	max: number,
): Promise<string | null> {
	const length = Number(response.headers.get('content-length'));
	if (Number.isFinite(length) && length > max) {
		await response.body?.cancel();
		return null;
	}
	if (response.body === null) return '';
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > max) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	return new TextDecoder('utf-8', { fatal: true }).decode(
		Buffer.concat(chunks),
	);
}
