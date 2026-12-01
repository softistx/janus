/**
 * The password steps every flow takes the same way: the type's rule, the
 * policy, the hasher, the comparison, and the rewrite of a stale hash.
 */

import { CredentialError } from '../../errors/janus-error';
import type { PasswordHasher, ResolvedType } from '../config';
import { unlessVersionConflict } from '../outage';
import type { UserRecord } from '../port/types';
import type { Context } from './create-context';

/** The type's password rule, or a wiring refusal for a JavaScript caller. */
export function passwordRule(type: ResolvedType, where: string) {
	if (type.password === null) {
		throw new TypeError(
			`${where}: the ${type.name} type does not sign in with a password — add password: { login } to it`,
		);
	}
	return type.password;
}

/** Refuses a password shorter than the policy. Reports the policy, never the password. */
export function checkPassword(
	type: ResolvedType,
	password: string,
	where: string,
): void {
	const minLength = type.password?.minLength ?? 8;
	if (typeof password !== 'string' || password.length < minLength) {
		throw new CredentialError(
			'PASSWORD_TOO_SHORT',
			`${where}: the password is shorter than the policy's ${minLength} characters`,
			{ minLength, userType: type.name },
		);
	}
}

/** The hasher. `janus()` refused a password type without one, so this is a wiring net. */
export function requireHasher(context: Context, where: string): PasswordHasher {
	if (context.hasher === null) {
		throw new TypeError(
			`${where}: no password hasher is wired — pass hasher: scryptHasher(), or bunHasher() on Bun`,
		);
	}
	return context.hasher;
}

/**
 * Whether `password` matches the stored hash. A hash whose prefix no wired
 * verifier claims is `HASH_UNSUPPORTED`, reporting the prefix, never the hash.
 */
export async function passwordMatches(
	context: Context,
	record: UserRecord,
	password: string,
	where: string,
): Promise<boolean> {
	const stored = record.password;
	if (stored === null) return false;

	const verifier = context.verifiers.find((candidate) =>
		stored.hash.startsWith(candidate.prefix),
	);
	if (verifier === undefined) {
		const hashPrefix = /^\$[^$]*\$/.exec(stored.hash)?.[0] ?? '(none)';
		throw new CredentialError(
			'HASH_UNSUPPORTED',
			`${where}: no wired verifier claims the prefix "${hashPrefix}"`,
			{ hashPrefix, userId: record.id, userType: record.type },
		);
	}

	return verifier.verify(password, stored.hash);
}

/**
 * The record, with its password hash rewritten by the current hasher when the
 * stored one is stale: written by another hasher — a `verifiers` one — or by
 * this one with other parameters. Called only once `password` has matched.
 *
 * The rewrite is conditioned on the version just read. Losing that race to a
 * concurrent update is not the sign-in's failure: the record is answered as
 * read, and the next sign-in tries again. A store failure still throws.
 */
export async function rehashed(
	context: Context,
	record: UserRecord,
	password: string,
): Promise<UserRecord> {
	const { hasher } = context;
	const stored = record.password;
	if (hasher === null || stored === null) return record;

	const stale =
		!stored.hash.startsWith(hasher.prefix) ||
		hasher.needsRehash?.(stored.hash) === true;
	if (!stale) return record;

	const written = await unlessVersionConflict(
		context.store.users.updateUser(
			record.id,
			{
				updatedAt: context.clock.now(),
				// The same password, so the same `updatedAt`: when it was *set*.
				password: {
					hash: await hasher.hash(password),
					updatedAt: stored.updatedAt,
				},
			},
			record.version,
		),
	);
	return written ?? record;
}

/**
 * Pads a wrong password's refusal up to the time one current-cost verify
 * takes, when its stored hash may be cheaper than that cost: another
 * hasher's (a `verifiers` one), or this one's with older parameters
 * (`needsRehash` true). A same-prefix hash on a hasher with no `needsRehash`
 * is trusted as current, as `rehashed` does. Without the pad, such a failure
 * answers faster than an unknown login's dummy verify, and the difference
 * says the account exists.
 *
 * `startedAt` is when the caller's real verify began (clock ms): only the
 * difference between the estimated current cost and the time spent since is
 * waited, so the refusal costs about one verify, not two. Before any sample
 * exists, one dummy verify is timed first: that first refusal costs at most
 * the cheap verify plus one current cost. The pad assumes a real-time clock:
 * a frozen clock without `sleep` measures 0, never waits, and re-measures
 * with one real verify on each such refusal. A hash costlier than the current cost still
 * answers slower; that limit is documented.
 */
export async function padToCurrentCost(
	context: Context,
	record: UserRecord,
	startedAt: number,
): Promise<void> {
	const { hasher } = context;
	const stored = record.password;
	if (hasher === null || stored === null) return;

	const cheaper =
		!stored.hash.startsWith(hasher.prefix) ||
		hasher.needsRehash?.(stored.hash) === true;
	if (!cheaper) return;
	const cost = await context.currentCost();
	// After the await: a first measure has used part of the time already.
	const wait = cost - (context.clock.now().getTime() - startedAt);
	if (wait <= 0) return;
	const { sleep } = context.clock;
	if (sleep === undefined) {
		await new Promise<void>((resolve) => setTimeout(resolve, wait));
	} else {
		// Awaited whatever it returns: a JavaScript sleep may return nothing.
		await sleep.call(context.clock, wait);
	}
}
