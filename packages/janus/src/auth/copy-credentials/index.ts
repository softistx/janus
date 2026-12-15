/**
 * `copyCredentials`: copies one user's sign-in credentials onto a user of
 * another janus instance, the operator step of an account merge. The shapes
 * are in `./types`; the checks in `./plan`; the writes here.
 *
 * **Validate everything, then write.** Every refusal is decided before the
 * first write. The writes that follow are not one transaction (the stores
 * share none): the user's password and second factor go in one atomic
 * `updateUser`, then the passkeys, then the links, one insert at a time. A
 * store failing in between leaves what was written, and the same call run
 * again finishes the rest — each kind skips what the target already holds.
 *
 * Nothing is moved: the source keeps every credential. No event is emitted
 * and nothing is logged; the report holds counts and states only.
 */

import { parseOptions } from './options';
import { plan } from './plan';
import { CopyCredentialsRefusal } from './refusal';
import { registered } from './registry';
import type { CopyCredentialsOptions, CopyCredentialsReport } from './types';
import { write } from './write';

export type { CopyCredentialsReason } from './refusal';
export { CopyCredentialsRefusal } from './refusal';
export type {
	CopyCredentialsCount,
	CopyCredentialsOptions,
	CopyCredentialsReport,
	CopyCredentialsSide,
	CopyCredentialsTake,
} from './types';

export async function copyCredentials(
	options: CopyCredentialsOptions,
): Promise<CopyCredentialsReport> {
	const parsed = parseOptions(options);
	const from = registered(parsed.from.auth);
	const to = registered(parsed.to.auth);
	if (from === undefined || to === undefined) {
		throw new CopyCredentialsRefusal(
			'unknown-instance',
			'copyCredentials: from.auth and to.auth must be what janus() answered',
		);
	}
	const planned = await plan(from, to, parsed);
	await write(planned);
	return planned.report;
}
