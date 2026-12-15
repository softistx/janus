/**
 * What a failed `copyCredentials` run left on the target, attached to the
 * error it threw. A refusal says it with `afterWrite`; a failure that is not
 * a refusal (a `StoreFailure` after the user write) has no such property and
 * is read through `copiedBeforeFailure`. A `WeakMap`, so that no property is
 * added to an error that is not ours and nothing is kept alive.
 */

import { CopyCredentialsRefusal } from './refusal';
import type { CopyCredentialsReport } from './types';

const left = new WeakMap<object, CopyCredentialsReport>();

/** Records `report` on `error`; a refusal gets its `afterWrite` set to match. */
export function markPartial(
	error: unknown,
	report: CopyCredentialsReport | undefined,
): void {
	if (typeof error !== 'object' || error === null) return;
	// A shared error object carries the report of the last run that failed on it.
	if (report !== undefined) left.set(error, report);
	else left.delete(error);
	else left.delete(error);
	if (error instanceof CopyCredentialsRefusal) {
		Object.defineProperty(error, 'afterWrite', {
			value: report !== undefined,
			configurable: true,
		});
	}
}

/**
 * The report of what a failed run left written on the target, for any error
 * it threw (a refusal or a `StoreFailure`), or `undefined` when nothing
 * remains: a failure before any write, or a copy fully withdrawn. A kind that
 * did not land reads `'not-taken'` and zero copied.
 */
export function copiedBeforeFailure(
	error: unknown,
): CopyCredentialsReport | undefined {
	return typeof error === 'object' && error !== null
		? left.get(error)
		: undefined;
}
