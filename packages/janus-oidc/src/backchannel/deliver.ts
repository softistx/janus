/** Delivering one logout token: a form POST with a timeout, and a bounded number of retries. */

import { ClientMetadataError } from '@softistx/janus-oauth';

export interface DeliveryContext {
	readonly fetch: (input: string, init: RequestInit) => Promise<Response>;
	readonly timeoutMs: number;
	/** Attempts after the first one. */
	readonly retries: number;
	/** Pause before the first retry; doubled for each next one. */
	readonly retryDelayMs: number;
}

export interface Delivery {
	readonly delivered: boolean;
	readonly attempts: number;
	/** The last HTTP status, when the client answered at all. */
	readonly status?: number;
	/** Why the last attempt failed, when it did: `network`, `timeout`, `blocked` (the address guard refused the URI, never retried) or `status <n>`. Never a raw message, which could carry the URI. */
	readonly error?: string;
}

/** A status worth another attempt: the client's server failed or asked to wait. A 4xx is the client refusing the token, and stays refused. */
function retryable(status: number): boolean {
	return status >= 500 || status === 408 || status === 429;
}

const pause = (ms: number) =>
	new Promise<void>((resolve) => setTimeout(resolve, ms));

async function attempt(
	ctx: DeliveryContext,
	uri: string,
	token: string,
): Promise<{ status?: number; error?: string; final?: boolean }> {
	try {
		const response = await ctx.fetch(uri, {
			method: 'POST',
			headers: {
				'content-type': 'application/x-www-form-urlencoded',
				'cache-control': 'no-store',
			},
			body: new URLSearchParams([['logout_token', token]]).toString(),
			// a redirect would send the token to a URI the client never registered
			redirect: 'manual',
			signal: AbortSignal.timeout(ctx.timeoutMs),
		});
		await response.body?.cancel();
		return { status: response.status };
	} catch (error) {
		// the guard refused the address: asking again would be refused again
		if (error instanceof ClientMetadataError) {
			return { error: 'blocked', final: true };
		}
		const timedOut = error instanceof Error && error.name === 'TimeoutError';
		return { error: timedOut ? 'timeout' : 'network' };
	}
}

/** POSTs `token` to `uri`. Never throws: the outcome is the answer. */
export async function deliver(
	ctx: DeliveryContext,
	uri: string,
	token: string,
): Promise<Delivery> {
	let last: { status?: number; error?: string; final?: boolean } = {};
	for (let attempts = 1; ; attempts++) {
		last = await attempt(ctx, uri, token);
		const { status } = last;
		if (status !== undefined && status >= 200 && status < 300) {
			return { delivered: true, attempts, status };
		}
		const final =
			last.final === true || (status !== undefined && !retryable(status));
		if (final || attempts > ctx.retries) {
			return {
				delivered: false,
				attempts,
				...(status === undefined ? {} : { status }),
				error: last.error ?? `status ${status}`,
			};
		}
		await pause(ctx.retryDelayMs * 2 ** (attempts - 1));
	}
}
