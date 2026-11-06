import type { JanusStores } from '../../auth/port/types';
import type { Id } from '../../ids/id';
import { passkeyRecord, passkeysOf } from '../fixtures';
import type { CaseContext, ConformanceCase, PortMethod } from '../types';

/** The outage case builder of `./outage`, passed in so the two files do not import each other. */
type OutageCase = <S extends keyof JanusStores>(
	slot: S,
	method: PortMethod<S>,
	call: (context: CaseContext) => Promise<unknown>,
	seed: (context: CaseContext) => Promise<void>,
) => ConformanceCase;

/**
 * One outage case per method of the optional passkey store, each needing the
 * slot as well as `faults`. The seeding is the slot's own: a passkey of `userId`.
 */
export function passkeyOutageCases(
	outage: OutageCase,
	userId: Id,
	now: Date,
): readonly ConformanceCase[] {
	const passkey = passkeyRecord({ userId });

	const seed = async ({ stores }: CaseContext) => {
		await passkeysOf(stores).insertPasskey(passkey);
	};

	const passkeyOutage = (
		method: PortMethod<'passkeys'>,
		call: (passkeys: ReturnType<typeof passkeysOf>) => Promise<unknown>,
	): ConformanceCase => ({
		...outage(
			'passkeys',
			method,
			({ stores }) => call(passkeysOf(stores)),
			seed,
		),
		needs: ['faults', 'passkeys'],
	});

	return [
		passkeyOutage('insertPasskey', (passkeys) =>
			passkeys.insertPasskey(passkey),
		),
		passkeyOutage('findPasskey', (passkeys) =>
			passkeys.findPasskey(passkey.credentialId),
		),
		passkeyOutage('listUserPasskeys', (passkeys) =>
			passkeys.listUserPasskeys(userId),
		),
		passkeyOutage('recordPasskeyUse', (passkeys) =>
			passkeys.recordPasskeyUse(
				userId,
				passkey.credentialId,
				{ counter: 1, backedUp: false, lastUsedAt: now },
				passkey.counter,
			),
		),
		passkeyOutage('renamePasskey', (passkeys) =>
			passkeys.renamePasskey(userId, passkey.credentialId, 'Phone'),
		),
		passkeyOutage('deletePasskey', (passkeys) =>
			passkeys.deletePasskey(userId, passkey.credentialId),
		),
		passkeyOutage('deleteUserPasskeys', (passkeys) =>
			passkeys.deleteUserPasskeys(userId),
		),
	];
}
