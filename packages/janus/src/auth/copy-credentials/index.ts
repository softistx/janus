/**
 * `copyCredentials`: copies one user's sign-in credentials onto a user of
 * another janus instance, the operator step of an account merge. The shapes
 * are in `./types`; the checks in `./plan`; the writes in `./write`.
 *
 * **Validate everything, then write.** Every refusal the plan can reach is
 * decided before the first write, and writes nothing. The writes that follow
 * are not one transaction (the stores share none): the password and second
 * factor go in one atomic `updateUser`, then the passkeys, then the links.
 * Two things can still go wrong after that first write: a store failing, and
 * the target changing under the run (removed, disabled, no longer proved, its
 * second factor gone) or another user taking a credential id. A change of the
 * target is a `CopyCredentialsRefusal` with `afterWrite` `true`; the passkeys
 * or links of that step are withdrawn, what earlier steps wrote stays, and
 * the same call run again finishes the rest — each kind skips what the
 * target already holds.
 *
 * Nothing is moved: the source keeps every credential. One
 * `user.credentialsCopied` event follows a run that copied something; it
 * carries the report (states and counts, no secret), and nothing is logged.
 */

import { emit } from '../events';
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
	CopyCredentialsPasskeyCount,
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
	const { report } = planned;
	if (
		report.password === 'copied' ||
		report.secondFactor === 'copied' ||
		report.passkeys.copied > 0 ||
		report.socialLinks.copied > 0
	) {
		await emit(
			to.context,
			'user.credentialsCopied',
			planned.target,
			to.context.clock.now(),
			{ credentials: report },
		);
	}
	return report;
}
