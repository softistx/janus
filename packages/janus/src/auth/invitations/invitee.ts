/** Who an invitation makes of the person who follows it: a new user, a user whose e-mail is now proved, or a user who already was. */

import type { ResolvedType } from '../config';
import type { Invitation } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';
import type { Create, Invitee } from './find-invitee';
import { passwordInvitee } from './password-invitee';
import { passwordlessInvitee } from './passwordless-invitee';

/**
 * The user the invitation is for, ready to be added to the scope: a type with
 * a password has its invitee choose one, a type without has nothing to choose.
 */
export function inviteeOf(
	typed: AnyTypeApi,
	type: ResolvedType,
	invitation: Invitation,
	create: Create,
	password: unknown,
	where: string,
): Promise<Invitee> {
	return type.password === null
		? passwordlessInvitee(typed, invitation, create, where)
		: passwordInvitee(typed, type, invitation, create, password, where);
}
