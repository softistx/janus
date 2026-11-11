/** Resolves `invitations.type`: the user types an invitation can be for, each refused at wiring when it cannot accept one. */

import type { ResolvedConfig, ResolvedType } from './resolved-config';

/** The user types listed, in order; the instance's only type when `type` is absent. */
export function resolveInvitationTypes(
	named: unknown,
	types: ReadonlyMap<string, ResolvedType>,
	at: string,
): NonNullable<ResolvedConfig['invitations']>['types'] {
	const [first, ...rest] = listOf(named, types, at);
	if (first === undefined) throw new TypeError(`${at}.type: no user type`);
	const listed: readonly [string, ...string[]] = [first, ...rest];
	for (const name of listed) {
		const resolved = types.get(name);
		// A password is chosen by the invitee, for the address they were invited at; no password, none to choose.
		if (
			resolved?.password != null &&
			resolved.password.login !== resolved.email
		) {
			throw new TypeError(
				`${at}.type: "${name}" must have no password, or sign in with a password whose login is its e-mail — an invitee chooses a password for the address they were invited at`,
			);
		}
	}
	return listed;
}

function listOf(
	named: unknown,
	types: ReadonlyMap<string, ResolvedType>,
	at: string,
): readonly string[] {
	if (named === undefined) {
		const [only, ...others] = types.keys();
		if (only === undefined || others.length > 0) {
			throw new TypeError(
				`${at}.type must name the user type an invitation makes: this instance has several`,
			);
		}
		return [only];
	}
	const names = Array.isArray(named) ? (named as unknown[]) : [named];
	if (
		names.length === 0 ||
		(typeof named !== 'string' && !Array.isArray(named))
	) {
		throw new TypeError(
			`${at}.type must be a user type, or a non-empty list of distinct user types`,
		);
	}
	const seen = new Set<string>();
	for (const name of names) {
		if (typeof name !== 'string' || !types.has(name)) {
			throw new TypeError(
				`${at}.type: "${String(name)}" is not a user type of this instance`,
			);
		}
		if (seen.has(name)) {
			throw new TypeError(`${at}.type: "${name}" is listed twice`);
		}
		seen.add(name);
	}
	return [...seen];
}
