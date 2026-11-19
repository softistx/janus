/** Ends a wait when a signal stops, even if the thing waited on ignores it. */

/**
 * Settles as `promise` does, or rejects with the signal's reason once it
 * aborts. A value that arrives after the abort is handed to `discard`, so a
 * late response's body can be cancelled instead of left open.
 */
export function untilAborted<T>(
	promise: Promise<T>,
	signal: AbortSignal,
	discard?: (late: T) => void,
): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		if (signal.aborted) {
			if (discard !== undefined) promise.then(discard, () => undefined);
			return reject(signal.reason);
		}
		const stop = () => {
			if (discard !== undefined) promise.then(discard, () => undefined);
			reject(signal.reason);
		};
		signal.addEventListener('abort', stop, { once: true });
		promise.then(resolve, reject).finally(() => {
			signal.removeEventListener('abort', stop);
		});
	});
}
