/**
 * Taking over a user who holds an e-mail and never proved it, on the word of
 * a provider that vouches for the address (`social.unverifiedHolder`).
 */

import type { SocialIdentity } from '../config';
import type { Context } from '../context';
import { emit } from '../events';
import { proveFirstEmail } from '../first-proof';
import type { UserRecord } from '../port/types';
import { linkStore } from './attach';
import type { Ending } from './finish';

/**
 * Whether the type's policy lets this sign-in replace `holder`: `'replace'`,
 * or a function that answers it. Anything else it answers refuses; what it
 * throws propagates, before anything was touched.
 */
export async function allowsReplacing(
	ending: Ending,
	holder: UserRecord,
	provider: string,
	identity: SocialIdentity,
): Promise<boolean> {
	const policy = ending.type.social?.unverifiedHolder ?? 'refuse';
	if (typeof policy !== 'function') return policy === 'replace';
	const answer: unknown = await policy(
		Object.freeze({ id: holder.id, type: holder.type }),
		Object.freeze({ ...identity, provider }),
	);
	return answer === 'replace';
}

/**
 * Makes the provider's proof the first proof of `record`'s e-mail, and
 * answers the proved record: nothing whoever made the account could hold
 * outlives it.
 *
 * `proveFirstEmail` goes first, under the version read: the password, the
 * avatar, the second factor, the passkeys, the API keys and every session,
 * and the tokens a session of theirs left waiting, a link flow among them.
 * Only once its write landed are the social links dropped — a first proof by
 * code or link has none to drop, since it cannot tell whose they are; here
 * the account's owner is the one arriving, with an account that is not
 * linked yet, so every link is somebody else's. A `VERSION_CONFLICT` (the
 * owner proved the address, or changed it, since the read) wrote nothing and
 * revokes and drops nothing: their links, sessions and keys stand. A link
 * flow already at the provider when the proof lands is refused by
 * `completeLink`, which compares the proof with the flow's start.
 *
 * An outage before the proof leaves the e-mail unproved, so the next sign-in
 * runs this again. One after its write leaves the account proved with no
 * credential: the next sign-in links it as a verified holder's, and answers
 * `replaced: false`.
 */
export async function replaceHolder(
	ending: Ending,
	record: UserRecord,
): Promise<UserRecord> {
	const { context, type, where } = ending;
	// The versioned write comes first: when the account was proved or changed
	// since it was read (`VERSION_CONFLICT`), nothing of its owner is dropped.
	let proved: UserRecord;
	try {
		proved = await proveFirstEmail(context, type, record, where, {
			revokeFirst: false,
		});
	} catch (error) {
		// A conflict wrote nothing: the account is its owner's, links included.
		if ((error as { code?: unknown }).code !== 'VERSION_CONFLICT') {
			await dropLinks(context, record);
		}
		throw error;
	}
	await dropLinks(context, proved);
	return proved;
}

/** Deletes each of the user's links, with `user.socialUnlinked` for each one this call deleted. */
async function dropLinks(context: Context, user: UserRecord): Promise<void> {
	const store = linkStore(context);
	for (const link of await store.listUserSocialLinks(user.id)) {
		if (await store.deleteSocialLink(user.id, link.provider, link.accountId)) {
			await emit(context, 'user.socialUnlinked', user, context.clock.now(), {
				provider: link.provider,
			});
		}
	}
}
