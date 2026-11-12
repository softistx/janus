/** `passkeys.signInOptions`: the challenge and options of a passwordless sign-in. */

import { mintId } from '../../ids/id';
import type { Context } from '../context';
import { issueOneTime } from '../one-time';
import type { PasskeySignInChallenge } from '../types';
import { requireFirstFactor } from './wiring';

/**
 * What marks a `passkeyRegistration` token as a sign-in's challenge. Its
 * owner is an id minted for the call, since nobody is known yet: a
 * registration, which compares the owner with the session's user, never
 * accepts it, and `passkeys.signIn` never accepts a registration's.
 */
export const SIGN_IN_ADDRESS = 'passkeySignIn';

export async function signInOptions(
	context: Context,
	where: string,
): Promise<PasskeySignInChallenge> {
	const { settings } = requireFirstFactor(context, where);
	const { secret, expiresAt } = await issueOneTime(context, {
		kind: 'passkeyRegistration',
		userId: mintId(context.clock.now().getTime()),
		address: SIGN_IN_ADDRESS,
		ttlMs: context.config.tokenTtlMs.passkeyRegistration,
	});
	const options = await settings.verifier.authenticationOptions({
		// The only factor must verify the user: the browser is told so.
		rp: { ...settings.rp, userVerification: 'required' },
		challenge: secret,
		allow: [],
	});
	return { options, challenge: secret, expiresAt };
}
