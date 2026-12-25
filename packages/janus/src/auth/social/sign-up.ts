/** A social sign-up: nobody holds the account or its e-mail, and the type lets a stranger in. */

import {
	EmailUnverifiedError,
	SocialError,
	StoreConflict,
	UserInvalidError,
} from '../../errors/janus-error';
import { normalizeEmail, type SocialIdentity } from '../config';
import { holderOfEmail } from '../context';
import { unlessLoginTaken } from '../outage';
import type { JsonObject } from '../port/types';
import { deleteUser } from '../users/delete';
import { insert } from '../users/insert';
import { accountTaken, attachLink } from './attach';
import { afterFlow, type Ending, finishSocial } from './finish';
import { linkHolder } from './link-holder';
import { profileOf } from './profile';

/**
 * Creates the user `social.signUp` describes, verified and with no password,
 * links the account and signs them in.
 *
 * - no `signUp`: `SIGN_UP_DISABLED`; nothing is created;
 * - an e-mail the provider does not vouch for (or none): `EMAIL_UNVERIFIED`;
 * - fields whose e-mail is not the provider's: `USER_INVALID`, before any write;
 * - a race for the e-mail lost to another sign-up: the winner is read again
 *   and linked, as a user matched by e-mail is.
 */
export async function signUpNew(
	ending: Ending,
	provider: string,
	identity: SocialIdentity,
) {
	const { context, type, where } = ending;
	const signUp = type.social?.signUp ?? false;
	if (signUp === false) {
		throw new SocialError(
			'SIGN_UP_DISABLED',
			`${where}: nobody holds this account's e-mail, and the user type does not sign strangers up`,
			afterFlow(ending, provider),
		);
	}
	if (identity.email === null || !identity.emailVerified) {
		throw new EmailUnverifiedError(
			`${where}: the provider does not vouch for an e-mail, so no account is created`,
			{ ...afterFlow(ending, provider), userType: type.name },
		);
	}

	const profile = Object.freeze({ ...identity, provider });
	const described = (await signUp(profile)) as Record<string, unknown> | null;
	const { password: _password, active: _active, ...fields } = described ?? {};
	const email = identity.email;
	const written = await unlessLoginTaken(
		insert(
			context,
			type,
			fields,
			where,
			(valid) => mustBeTheirs(valid, ending, email),
			{
				emailVerified: true,
			},
		),
	);
	if (written instanceof StoreConflict) {
		// Lost the race for the address: whoever won is who the e-mail matches.
		const winner = await holderOfEmail(context, type, email);
		if (winner === null) throw written;
		return linkHolder(ending, winner, provider, identity);
	}

	// The user exists but has no link yet: whatever stops the link — the
	// account taken meanwhile, an outage — takes the user back, and rethrows.
	// The rollback is settled, not awaited bare: if it fails too, the link's
	// failure is the one thrown, not the rollback's. The leftover user has a
	// verified e-mail and no link, so the next social sign-in links it.
	let linked = false;
	try {
		const attached = await attachLink(
			context,
			written,
			provider,
			identity,
			ending.where,
		);
		if (attached.taken) throw accountTaken(ending, provider);
		linked = true;
	} finally {
		if (!linked) {
			await Promise.allSettled([deleteUser(context, type, written.id)]);
		}
	}
	return finishSocial(ending, written, {
		provider,
		accountId: identity.accountId,
		created: true,
		linked: true,
		replaced: false,
		profile: profileOf(identity),
	});
}

/** Throws unless the validated fields hold the provider's e-mail, normalised as a login is. */
function mustBeTheirs(fields: JsonObject, ending: Ending, email: string): void {
	const held = fields[ending.type.email];
	if (
		typeof held !== 'string' ||
		normalizeEmail(held) !== normalizeEmail(email)
	) {
		throw new UserInvalidError(
			`${ending.where}: the fields do not match the ${ending.type.name} schema (1 issue, at ${ending.type.email})`,
			{
				issues: [
					{
						path: [ending.type.email],
						message: "is not the provider's e-mail",
					},
				],
				userType: ending.type.name,
			},
		);
	}
}
