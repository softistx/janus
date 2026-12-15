/** The options a browser needs to answer with a passkey, for a challenge already issued. */

import type { Context } from '../context';
import { requireSettings } from '../second-factor/factor';
import { type AssertionPurpose, assertionChallenge } from './challenge';
import { rpIdOf } from './relying-party';

/**
 * The JSON for `navigator.credentials.get`, allowing the user's passkeys —
 * or `null` when `janus()` was given no `passkeys`, or the user holds none.
 */
export async function assertionOptions(
	context: Context,
	userId: string,
	purpose: AssertionPurpose,
	secret: string,
	where: string,
	requireUserVerified = false,
): Promise<Readonly<Record<string, unknown>> | null> {
	const settings = context.config.passkeys;
	const store = context.store.passkeys;
	if (settings === null || store === undefined) return null;
	// Only the instance's own relying party: the options name one `rpId`, and a
	// legacy credential signs in through `passkeys.signIn` alone.
	const held = (await store.listUserPasskeys(userId)).filter(
		(passkey) => rpIdOf(settings, passkey) === settings.rp.rpId,
	);
	if (held.length === 0) return null;
	const sealer = requireSettings(
		context,
		where,
		'a passkey challenge is being made',
	).sealer;
	return settings.verifier.authenticationOptions({
		rp: requireUserVerified
			? { ...settings.rp, userVerification: 'required' as const }
			: settings.rp,
		challenge: assertionChallenge(sealer, purpose, secret),
		allow: held.map((passkey) => ({
			credentialId: passkey.credentialId,
			transports: passkey.transports,
		})),
	});
}
