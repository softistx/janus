/** Wiring refusals for `passkeys`: bare `TypeError`s, since only wiring produces one. */

import type { ResolvedConfig } from '../config';
import type { Context } from '../context';
import type { JanusStores, PasskeyStore } from '../port/types';

/**
 * `passkeys` needs `store.passkeys`: the slot is optional so an application
 * without passkeys carries none, and this is where the one that has them is
 * told which store to change.
 */
export function refusePasskeysWithoutSlot(
	resolved: ResolvedConfig,
	store: JanusStores,
	where: string,
): void {
	if (resolved.passkeys !== null && store.passkeys === undefined) {
		throw new TypeError(
			`${where}: janus() is given passkeys and store.passkeys is missing — createMemoryStores() has it; an adapter's stores need its passkeys table or collection`,
		);
	}
}

/** What the flows work with, or a wiring refusal when `passkeys` was not configured. */
export function requirePasskeys(
	context: Context,
	where: string,
): {
	readonly settings: NonNullable<ResolvedConfig['passkeys']>;
	readonly store: PasskeyStore;
} {
	const settings = context.config.passkeys;
	const store = context.store.passkeys;
	if (settings === null || store === undefined) {
		throw new TypeError(
			`${where}: janus() was given no passkeys — pass passkeys: { rpId, rpName, origins, verifier }`,
		);
	}
	return { settings, store };
}

/**
 * What the passwordless flows work with, or a wiring refusal when
 * `passkeys.firstFactor` was not turned on.
 */
export function requireFirstFactor(
	context: Context,
	where: string,
): {
	readonly settings: NonNullable<ResolvedConfig['passkeys']>;
	readonly store: PasskeyStore;
} {
	const wired = requirePasskeys(context, where);
	if (!wired.settings.firstFactor) {
		throw new TypeError(
			`${where}: passkeys.firstFactor is not on — a passkey is a second factor only; pass passkeys: { …, firstFactor: true } to sign in with one alone`,
		);
	}
	return wired;
}
