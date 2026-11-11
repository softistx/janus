/** The invitee of a user type with no password: nothing to choose, so the e-mail is proved and the person signed in. */

import type { Invitation } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';
import { type Create, findInvitee, type Invitee } from './find-invitee';

/**
 * Nobody holds the address: the user `create` describes is made, their e-mail
 * proved. A user whose e-mail was never proved gets it proved
 * (`verifyEmail.proveFirst`, which drops what an unproved account held). A
 * user with a proved e-mail is left as they are (`proved: false`), and signs
 * in with the link or code they already use. A password given is ignored.
 */
export async function passwordlessInvitee(
	typed: AnyTypeApi,
	invitation: Invitation,
	create: Create,
	where: string,
): Promise<Invitee> {
	const { user, created } = await findInvitee(
		typed,
		invitation,
		async () => create(invitation),
		where,
	);
	if (!created && user.emailVerified) return { user, proved: false };
	const first = await typed.verifyEmail.proveFirst(user);
	// A holder proved in a race is left as they are: no session, `signIn`.
	return { user: first.user, proved: first.proved };
}
