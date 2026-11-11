/** Resolves `invitations`: the user types, the lifetime and the limit, each refused at wiring when it cannot work. */

import { parseDuration } from '../../time/duration';
import type { InvitationsConfig } from './invitations-config';
import { resolveInvitationTypes } from './resolve-invitation-types';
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

	const names = resolveInvitationTypes(config.type, types, at);

	return {
		types: names,
		lifetimeMs: parseDuration(config.lifetime ?? '7d', `${at}.lifetime`),
		maxPending: maxPending ?? null,
		create: config.create,
		beforeAccept: config.beforeAccept ?? null,
		onAccepted: config.onAccepted,
		events: config.events ?? null,
	};
}
