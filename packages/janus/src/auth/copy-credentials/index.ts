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
 * What a stopped run left is told three ways: `afterWrite` on a refusal,
 * `copiedBeforeFailure(error)` on any error (the report of what stayed), and
 * one `user.credentialsCopied` event with `partial: true`. Nothing remaining,
 * nothing said.
 *
 * Nothing is moved: the source keeps every credential. One
 * `user.credentialsCopied` event follows a run that copied something; it
 * carries the report (states and counts, no secret), and nothing is logged.
 */

import { emit } from '../events';
import { parseOptions } from './options';
import { markPartial } from './partial';
import { plan } from './plan';
import { CopyCredentialsRefusal } from './refusal';
import { registered } from './registry';
import type { CopyCredentialsOptions, CopyCredentialsReport } from './types';
import { nothingWritten, type Written, write } from './write';

export { copiedBeforeFailure } from './partial';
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
	const written = nothingWritten();
	const [outcome] = await Promise.allSettled([write(planned, written)]);
	if (outcome === undefined || outcome.status === 'rejected') {
		const left = remains(planned.report, written);
		markPartial(outcome?.reason, left);
		if (left !== undefined) {
			// A copy that stopped half way tells its listeners what stayed;
			// a listener failing must not mask the failure of the run.
			await Promise.allSettled([
				emit(
					to.context,
					'user.credentialsCopied',
					planned.target,
					to.context.clock.now(),
					{
						credentials: left,
						partial: true,
					},
				),
			]);
		}
		throw outcome?.reason;
	}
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

/**
 * The report of what a stopped run left stored, or `undefined` when nothing
 * remains. What did not land reads `'not-taken'` (zero copied); the counts
 * the plan decided on what the target already held stay as planned.
 */
function remains(
	planned: CopyCredentialsReport,
	written: Written,
): CopyCredentialsReport | undefined {
	if (!written.user && written.passkeys === 0 && written.links === 0) {
		return undefined;
	}
	return {
		password:
			planned.password === 'copied' && !written.user
				? 'not-taken'
				: planned.password,
		secondFactor:
			planned.secondFactor === 'copied' && !written.user
				? 'not-taken'
				: planned.secondFactor,
		recoveryCodesReset: written.user && planned.recoveryCodesReset,
		passkeys: { ...planned.passkeys, copied: written.passkeys },
		socialLinks: { ...planned.socialLinks, copied: written.links },
	};
}
