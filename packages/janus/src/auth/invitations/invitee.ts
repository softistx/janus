/** Who an invitation makes of the person who follows it: a new user, a user whose e-mail is now proved, or a user who already was. */

import {
	PasswordRequiredError,
	UserInactiveError,
} from '../../errors/janus-error';
import type { ResolvedType } from '../config';
import { type AnyUser, checkPassword } from '../context';
import type { Invitation } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';

type Create = (
	invitation: Invitation,
) => Record<string, unknown> | Promise<Record<string, unknown>>;

/** A password is something to choose: a non-empty string. */
function required(password: unknown, where: string): string {
	if (typeof password !== 'string' || password === '') {
		throw new PasswordRequiredError(
			`${where}: choose a password to accept this invitation`,
		);
	}
	return password;
}

/**
 * The user the invitation is for, ready to be added to the scope.
 * `proved` is `false` for a user who already held a proved e-mail: they are
 * left as they are, and the password given is ignored.
 *
 * `PASSWORD_REQUIRED` is thrown before anything is written when the address
 * has no user, or has one whose e-mail was never proved. A user created here
 * holds no password until the e-mail is proved, because proving it drops
 * one (`verifyEmail.proveFirst`), and the password is set after.
 */
export async function inviteeOf(
	typed: AnyTypeApi,
	type: ResolvedType,
	invitation: Invitation,
	create: Create,
	password: unknown,
	where: string,
): Promise<{ readonly user: AnyUser; readonly proved: boolean }> {
	const { user, created } = await typed.findOrCreate(
		invitation.email,
		async () => {
			checkPassword(type, required(password, where), where);
			return create(invitation);
		},
	);
	if (!user.active) {
		throw new UserInactiveError(`${where}: the user is inactive`, {
			userId: user.id,
			userType: user.type,
		});
	}
	if (!created && user.emailVerified) return { user, proved: false };

	const chosen = required(password, where);
	checkPassword(type, chosen, where);
	const first = await typed.verifyEmail.proveFirst(user);
	const withPassword = await typed.setPassword(first.user, chosen);
	return { user: withPassword, proved: true };
}
