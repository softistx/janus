/** What an answer may be: JSON, and no larger than a cap. */

import { GuardError } from './guard-error';

/** Bytes an answer may hold when the caller names no other cap. */
export const DEFAULT_MAX_BYTES = 64 * 1024;
/** Bytes a key set or a userinfo answer may hold. */
export const LARGE_MAX_BYTES = 256 * 1024;

/** `application/json`, or a structured `application/*+json` (`jwk-set+json`), parameters ignored. */
export function isJson(contentType: string | null): boolean {
	const type = (contentType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
	return /^application\/(?:[a-z0-9.!#$&^_-]+\+)?json$/.test(type);
}

/**
 * Reads the answer into memory, refusing past `max` bytes: `Content-Length`
 * first, then the count of the stream, which is cancelled at the first byte
 * over. Returns a new `Response` holding the buffered body, which the
 * caller (oauth4webapi) reads as usual. A stopped `signal` ends the read.
 */
export async function capped(
	response: Response,
	max: number,
	signal: AbortSignal,
): Promise<Response> {
	const declared = response.headers.get('content-length');
	if (declared !== null && Number(declared) > max) {
		await response.body?.cancel().catch(() => undefined);
		throw new GuardError('oversize');
	}
	const chunks: Uint8Array[] = [];
	let total = 0;
	const reader = response.body?.getReader();
	const stopped = new Promise<never>((_resolve, reject) => {
		if (signal.aborted) reject(signal.reason);
		signal.addEventListener('abort', () => reject(signal.reason), {
			once: true,
		});
	});
	stopped.catch(() => undefined);
	while (reader !== undefined) {
		const { done, value } = await Promise.race([reader.read(), stopped]).catch(
			async (stop: unknown) => {
				await reader.cancel().catch(() => undefined);
				throw stop;
			},
		);
		if (done) break;
		total += value.byteLength;
		if (total > max) {
			await reader.cancel().catch(() => undefined);
			throw new GuardError('oversize');
		}
		chunks.push(value);
	}
	const body = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		body.set(chunk, offset);
		offset += chunk.byteLength;
	}
	const headers = new Headers(response.headers);
	headers.delete('content-length');
	headers.delete('content-encoding');
	const empty = total === 0 && [101, 204, 205, 304].includes(response.status);
	return new Response(empty ? null : body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}
