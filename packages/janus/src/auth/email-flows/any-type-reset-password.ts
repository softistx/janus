/**
 * The confirmation of a password reset at the root of an instance with several
 * user types: for the page that follows the link and does not know the user's
 * type.
 */

import type { Id } from '../../ids/id';
import type { AnyUser, Context } from '../context';
import type { ResetPasswordConfirmOptions } from '../types';
import { confirmReset } from './confirm-reset';
import { inspectReset } from './inspect-reset';

/**
 * `{ resetPassword: { confirm } }`. Built whatever the types, as each type's
 * flows are; the types show it only when one has a password and an e-mail, and
 * a user of a type without a password is `TOKEN_UNKNOWN`. `request` and
 * `prepare` stay on each type: they need the type to find the holder of the
 * address.
 */
export function anyTypeResetPassword(context: Context): {
	readonly resetPassword: {
		confirm(
			token: string,
			password: string,
			options?: ResetPasswordConfirmOptions<AnyUser>,
		): Promise<AnyUser>;
		inspect(token: string): Promise<{ id: Id; type: string } | null>;
	};
} {
	return {
		resetPassword: {
			confirm: (secret, password, options) =>
				confirmReset(
					context,
					null,
					secret,
					password,
					'resetPassword.confirm',
					options,
				),
			inspect: async (secret) => {
				const found = await inspectReset(
					context,
					null,
					String(secret),
					'resetPassword.inspect',
				);
				return found === null
					? null
					: { id: found.user.id, type: found.type.name };
			},
		},
	};
}
