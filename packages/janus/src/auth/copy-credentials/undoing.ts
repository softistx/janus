/**
 * Runs a step of the write and, when it fails, withdraws what it had written,
 * trying every withdrawal. The original failure is what the caller gets; the
 * withdrawals that failed too ride on its `cause`, as an `AggregateError`
 * (the error the cause held before, if any, comes first in its `errors`).
 *
 * No `catch` and no two-argument `then` (the outage scan forbids both in
 * auth): `Promise.allSettled` settles the step and the withdrawals where they
 * are made, and the original is rethrown from the result.
 */
export async function undoing(
	work: () => Promise<void>,
	undo: () => readonly Promise<unknown>[],
): Promise<void> {
	const [outcome] = await Promise.allSettled([work()]);
	if (outcome === undefined || outcome.status === 'fulfilled') return;
	const settled = await Promise.allSettled(undo());
	const failures = settled.flatMap((one) =>
		one.status === 'rejected' ? [one.reason as unknown] : [],
	);
	throw withCleanupFailures(outcome.reason, failures);
}

function withCleanupFailures(original: unknown, failures: unknown[]): unknown {
	if (failures.length === 0) return original;
	const message =
		'copyCredentials: the withdrawal of what the run had written failed';
	if (!(original instanceof Error)) {
		return new AggregateError([original, ...failures], message);
	}
	const prior = original.cause;
	Object.defineProperty(original, 'cause', {
		value: new AggregateError(
			prior === undefined ? failures : [prior, ...failures],
			message,
		),
		configurable: true,
		writable: true,
	});
	return original;
}
