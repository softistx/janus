/** Resolves `invitations`: the user type, the lifetime and the limit, each refused at wiring when it cannot work. */

import { parseDuration } from '../../time/duration';
import type { InvitationsConfig } from './invitations-config';
import type { ResolvedConfig, ResolvedType } from './resolved-config';

export function resolveInvitations(
	config: InvitationsConfig | undefined,
	types: ReadonlyMap<string, ResolvedType>,
	where: string,
): ResolvedConfig['invitations'] {
	if (config === undefined) return null;
	const at = `${where}: invitations`;
	if (typeof config !== 'object' || config === null) {
		throw new TypeError(`${at} must be an object`);
	}

	if (typeof config.create !== 'function') {
		throw new TypeError(
			`${at}.create must be a function that returns the fields of the user an invitation makes`,
		);
	}
	if (typeof config.onAccepted !== 'function') {
		throw new TypeError(
			`${at}.onAccepted must be a function: where the application adds the new user to the scope`,
		);
	}
	if (
		config.beforeAccept !== undefined &&
		typeof config.beforeAccept !== 'function'
	) {
		throw new TypeError(
			`${at}.beforeAccept must be a function that may refuse an acceptance`,
		);
	}
	if (config.events !== undefined && typeof config.events !== 'function') {
		throw new TypeError(
			`${at}.events must be a function that takes an invitation event`,
		);
	}

	const maxPending = config.maxPending;
	if (
		maxPending !== undefined &&
		(!Number.isInteger(maxPending) || maxPending < 1 || maxPending > 10_000)
	) {
		throw new TypeError(`${at}.maxPending must be an integer from 1 to 10000`);
	}

	const type = typeOf(config.type, types, at);
	const resolved = types.get(type);
	if (
		resolved?.password == null ||
		resolved.password.login !== resolved.email
	) {
		throw new TypeError(
			`${at}.type: "${type}" must sign in with a password whose login is its e-mail — an invitee chooses a password for the address they were invited at`,
		);
	}

	return {
		type,
		lifetimeMs: parseDuration(config.lifetime ?? '7d', `${at}.lifetime`),
		maxPending: maxPending ?? null,
		create: config.create,
		beforeAccept: config.beforeAccept ?? null,
		onAccepted: config.onAccepted,
		events: config.events ?? null,
	};
}

function typeOf(
	named: string | undefined,
	types: ReadonlyMap<string, ResolvedType>,
	at: string,
): string {
	if (named === undefined) {
		const [only, ...others] = types.keys();
		if (only === undefined || others.length > 0) {
			throw new TypeError(
				`${at}.type must name the user type an invitation makes: this instance has several`,
			);
		}
		return only;
	}
	if (typeof named !== 'string' || !types.has(named)) {
		throw new TypeError(
			`${at}.type: "${String(named)}" is not a user type of this instance`,
		);
	}
	return named;
}
