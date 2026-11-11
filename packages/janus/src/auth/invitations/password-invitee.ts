/** The invitee of a user type with a password: the invitee chooses one for the address they were invited at. */

import { PasswordRequiredError } from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import { checkPassword } from '../context';
import type { Invitation } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';
import { type Create, findInvitee, type Invitee } from './find-invitee';

/** A password is something to choose: a non-empty string. */
function isChosen(password: unknown): password is string {
	return typeof password === 'string' && password !== '';
}

function required(password: unknown, where: string): string {
	if (!isChosen(password)) {
		throw new PasswordRequiredError(
			`${where}: choose a password to accept this invitation`,
		);
	}
	return password;
}

/**
 * `proved` is `false` for a user who already held a proved e-mail and has a
 * password: they are left as they are, and the password given is ignored. One
 * with a proved e-mail and no password — what a `setPassword` that failed after
 * `proveFirst` leaves — gets the password given, if any, and is signed in.
 *
 * `PASSWORD_REQUIRED` is thrown before anything is written when the address
 * has no user, or has one whose e-mail was never proved. A user created here
 * holds no password until the e-mail is proved, because proving it drops
 * one (`verifyEmail.proveFirst`), and the password is set after.
 */
export async function passwordInvitee(
	typed: AnyTypeApi,
	type: ResolvedType,
	invitation: Invitation,
	create: Create,
	password: unknown,
	where: string,
): Promise<Invitee> {
	const { user, created } = await findInvitee(
		typed,
		invitation,
		async () => {
			checkPassword(type, required(password, where), where);
			return create(invitation);
		},
		where,
	);
	if (!created && user.emailVerified) {
		// A proved user with no password is what a failed `setPassword` leaves: the
		// retry sets the one given, so they can sign in. One who has a password is
		// left as they are.
		if (user.hasPassword || !isChosen(password)) return { user, proved: false };
		checkPassword(type, password, where);
		return { user: await typed.setPassword(user, password), proved: true };
	}

	const chosen = required(password, where);
	checkPassword(type, chosen, where);
	const first = await typed.verifyEmail.proveFirst(user);
	const withPassword = await typed.setPassword(first.user, chosen);
	return { user: withPassword, proved: true };
}
