/**
 * What the step-up's specs share: a user signed in, the session they hold,
 * and a request that presents it. Specs only — no case lives here.
 */

import {
	ada,
	bearer,
	password,
	type setup,
	signUpProved,
} from '../../../test/auth';
import {
	assertion,
	secondFactorChallenge,
	type setup as setupWithPasskeys,
	withPasskey,
} from '../../../test/passkeys';

/** Ada, signed up and signed in: the session a step-up confirms. */
export async function signedIn(context: ReturnType<typeof setup>) {
	const { auth } = context;
	await signUpProved(auth, { ...ada, password });
	const signed = await auth.signIn({ email: ada.email, password });
	return {
		user: signed.user,
		session: signed.session,
		request: bearer(signed.token),
	};
}

/** A code that is not `code`: the one a user mistypes. */
export const other = (code: string) =>
	code === '000000' ? '111111' : '000000';

/** Ada with a TOTP and a passkey, signed in through the passkey: the session to confirm. */
export async function signedInWithPasskey(
	context: ReturnType<typeof setupWithPasskeys>,
) {
	const base = await withPasskey(context);
	const issued = await secondFactorChallenge(context.auth);
	const signed = await context.auth.secondFactor.confirmPasskey(
		issued.challenge,
		assertion(issued.passkeyOptions, base.credentialId, { counter: 1 }),
	);
	context.clock.advance(30_000);
	return { ...base, request: bearer(signed.token), session: signed.session };
}
