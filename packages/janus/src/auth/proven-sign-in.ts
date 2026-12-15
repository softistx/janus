/**
 * Signing in a user the application proved by its own means — an
 * invitation token it issued, a channel of its own: no credential checked
 * here, so nothing to count, nothing to send and nothing to spend.
 */

import { UserInactiveError } from '../errors/janus-error';
import type { At } from './at';
import type { ResolvedType } from './config';
import { type AnyUser, type Context, getRecord, refId } from './context';
import { deviceHint, reportNewDevice } from './devices';
import type { Finish } from './email-sign-in';
import { isMultiFactor, ownOption, provenAmr, provenAt } from './sessions/amr';
import type { ProvenSignInApi, SignInResult } from './types';

/** The options `signInProven` reads; any other key is a wiring mistake. */
const OPTIONS = new Set(['device', 'deviceLabel', 'amr', 'authenticatedAt']);

/**
 * The proof `options` carries: the `amr` checked and deduped (none: `[]`),
 * and when it was made — at most now, and not older than the session's own
 * cap, since a longer-lived proof than the session would outlive it. A key
 * `signInProven` does not read is a bare `TypeError`.
 */
function proofOf(
	options: object | undefined,
	type: ResolvedType,
	now: Date,
	where: string,
): { amr: string[]; authenticatedAt: Date | undefined } {
	for (const key of Object.keys(options ?? {})) {
		if (!OPTIONS.has(key)) {
			throw new TypeError(
				`${where}: options.${key} is not an option — device, deviceLabel, amr and authenticatedAt only`,
			);
		}
	}
	const givenAmr = ownOption(options, 'amr', where);
	const givenAt = ownOption(options, 'authenticatedAt', where);
	const amr = givenAmr === undefined ? [] : provenAmr(givenAmr, where);
	if (givenAt === undefined) return { amr, authenticatedAt: undefined };
	const authenticatedAt = provenAt(
		givenAt,
		now,
		where,
		'options.authenticatedAt',
	);
	const cap = Math.min(type.lifespanMs, type.absoluteMs ?? type.lifespanMs);
	if (now.getTime() - authenticatedAt.getTime() > cap) {
		throw new TypeError(
			`${where}: options.authenticatedAt is older than the session cap`,
		);
	}
	return { amr, authenticatedAt };
}

/**
 * `signInProven` for one user type: the user read by id — `NOT_FOUND` for
 * nobody, as `get` — refused when inactive, then finished as every sign-in
 * is, by `secondFactor.finish`: a session, or a challenge for an active
 * factor.
 *
 * No throttle is counted and no count restarted, no token issued or spent,
 * no e-mail proved: the proof is the application's, and links and codes
 * already sent keep working.
 *
 * A proof made elsewhere travels in `options`: its `amr` is recorded as
 * given, once checked, and its `authenticatedAt` becomes the session's. A
 * multi-factor `amr` (`mfa`, or a user-verified passkey) counts as the second
 * factor: none is asked for.
 */
export function provenSignInFlows(
	context: Context,
	type: ResolvedType,
	at: At,
	finish: Finish,
): ProvenSignInApi<AnyUser, SignInResult<AnyUser>> {
	return {
		async signInProven(user, options) {
			const where = at('signInProven');
			const device = deviceHint(context, options, where);
			const { amr, authenticatedAt } = proofOf(
				options,
				type,
				context.clock.now(),
				where,
			);
			const record = await getRecord(context, refId(user), type.name, where);
			if (!record.active) {
				throw new UserInactiveError(`${where}: the user is inactive`, {
					userId: record.id,
					userType: type.name,
				});
			}
			const result = await finish(record, where, device, amr, {
				satisfied: isMultiFactor({ amr }),
				...(authenticatedAt === undefined ? {} : { authenticatedAt }),
			});
			await reportNewDevice(context, result);
			return result;
		},
	};
}
