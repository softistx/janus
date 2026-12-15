/**
 * Which relying party a stored passkey belongs to: the instance's, or one of
 * the legacy ones `passkeys.legacyRpIds` lists. **An exact match on a string,
 * never a suffix or a prefix**: a record naming `evil-a.example` or
 * `a.example.evil.test` finds no entry.
 */

import type { ResolvedConfig } from '../config';
import type { PasskeyRecord } from '../port/types';
import type { PasskeyRelyingParty } from './verifier';

type Settings = NonNullable<ResolvedConfig['passkeys']>;

/** The `rpId` a record was registered under: its own, or the instance's when it names none. */
export function rpIdOf(
	settings: Settings,
	record: Pick<PasskeyRecord, 'rpId'>,
): string {
	return record.rpId ?? settings.rp.rpId;
}

/**
 * The relying party for `rpId`: the instance's, or the legacy entry's (with
 * **its** origins only), or `null` when no entry lists it — a sunset entry,
 * or a value nobody configured.
 */
export function relyingPartyFor(
	settings: Settings,
	rpId: string,
): PasskeyRelyingParty | null {
	if (rpId === settings.rp.rpId) return settings.rp;
	return settings.legacy.get(rpId) ?? null;
}

/** Whether a passkey is registered under a relying party other than the instance's. */
export function isLegacy(
	settings: Settings,
	record: Pick<PasskeyRecord, 'rpId'>,
): boolean {
	return rpIdOf(settings, record) !== settings.rp.rpId;
}
