/** `passkeys.signInOptions`: the challenge and options of a passwordless sign-in. */

import { PasskeyError } from '../../errors/janus-error';
import { mintId } from '../../ids/id';
import type { ResolvedConfig } from '../config';
import type { Context } from '../context';
import { issueOneTime } from '../one-time';
import type { PasskeySignInChallenge } from '../types';
import { relyingPartyFor } from './relying-party';
import { requireFirstFactor } from './wiring';

/**
 * What marks a `passkeyRegistration` token as a sign-in's challenge. Its
 * owner is an id minted for the call, since nobody is known yet: a
 * registration, which compares the owner with the session's user, never
 * accepts it, and `passkeys.signIn` never accepts a registration's.
 *
 * A challenge issued for a legacy `rpId` carries it after a colon
 * (`passkeySignIn:a.example.com`): `signIn` reads the relying party back from
 * the token, never from anything the visitor sends.
 */
export const SIGN_IN_ADDRESS = 'passkeySignIn';

/** The token address of a sign-in challenge for `rpId`. */
function addressFor(
	settings: NonNullable<ResolvedConfig['passkeys']>,
	rpId: string,
): string {
	return rpId === settings.rp.rpId
		? SIGN_IN_ADDRESS
		: `${SIGN_IN_ADDRESS}:${rpId}`;
}

/**
 * The `rpId` a sign-in challenge was issued for, or `null` when the address
 * is not a sign-in's, or names a relying party no entry lists any more.
 */
export function signInRpId(
	settings: NonNullable<ResolvedConfig['passkeys']>,
	address: string,
): string | null {
	if (address === SIGN_IN_ADDRESS) return settings.rp.rpId;
	if (!address.startsWith(`${SIGN_IN_ADDRESS}:`)) return null;
	const rpId = address.slice(SIGN_IN_ADDRESS.length + 1);
	return rpId !== settings.rp.rpId && settings.legacy.has(rpId) ? rpId : null;
}

export async function signInOptions(
	context: Context,
	given: unknown,
	where: string,
): Promise<PasskeySignInChallenge> {
	const { settings } = requireFirstFactor(context, where);
	const rpId = requestedRpId(given, settings.rp.rpId);
	// Only the instance's `rpId` or a listed legacy one: nothing else is
	// ever put in a challenge, and nothing is issued before this is known.
	const party = rpId === null ? null : relyingPartyFor(settings, rpId);
	if (rpId === null || party === null) {
		throw new PasskeyError(
			'PASSKEY_INVALID',
			`${where}: rpId is neither the instance's nor a configured legacy one`,
			{ reason: 'rpId' },
		);
	}
	const { secret, expiresAt } = await issueOneTime(context, {
		kind: 'passkeyRegistration',
		userId: mintId(context.clock.now().getTime()),
		address: addressFor(settings, rpId),
		ttlMs: context.config.tokenTtlMs.passkeyRegistration,
	});
	const options = await settings.verifier.authenticationOptions({
		// The only factor must verify the user: the browser is told so.
		rp: { ...party, userVerification: 'required' },
		challenge: secret,
		allow: [],
	});
	return { options, challenge: secret, expiresAt };
}

/**
 * The `rpId` the call asks for: `{ rpId }`, or the instance's when it names
 * none. `null` for anything else — the value is usually the page's host, so a
 * wrong type is a refusal like a wrong host, never a crash.
 */
function requestedRpId(given: unknown, fallback: string): string | null {
	if (given === undefined) return fallback;
	if (typeof given !== 'object' || given === null) return null;
	const { rpId } = given as { rpId?: unknown };
	if (rpId === undefined) return fallback;
	return typeof rpId === 'string' ? rpId : null;
}
