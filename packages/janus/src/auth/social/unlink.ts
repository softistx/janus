/** `social.unlink` and `social.list`. */

import { SocialError, UnsupportedError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { type Context, findRecord, refId } from '../context';
import { emit } from '../events';
import type { SocialLink, UserRef } from '../types';
import { linkStore, toSocialLink } from './attach';
import { isFormerLink } from './former-link';

/**
 * Deletes one of a user's links. `false` for a link that is not theirs or
 * not there. **Refuses to leave the user no way to sign in**
 * (`LAST_SIGN_IN_METHOD`): a way is a password, another link, and — on a type
 * with no password — a verified e-mail.
 */
export async function unlinkAccount(
	context: Context,
	user: UserRef,
	link: { readonly provider: string; readonly accountId: string },
): Promise<boolean> {
	const id = refId(user);
	const { provider, accountId } = link ?? {};
	if (
		!isId(id) ||
		typeof provider !== 'string' ||
		typeof accountId !== 'string'
	) {
		return false;
	}
	const record = await findRecord(context, id, null);
	const type =
		record === null ? undefined : context.config.types.get(record.type);
	if (record === null || type?.social == null) return false;

	const store = linkStore(context);
	const held = await store.findSocialLink(provider, accountId);
	if (held === null || held.userId !== record.id) return false;

	// A former link signs nobody in (`./former-link`): it is not a way.
	const others = (await store.listUserSocialLinks(record.id)).filter(
		(other) =>
			(other.provider !== provider || other.accountId !== accountId) &&
			!isFormerLink(other, record),
	);
	const ways =
		(record.password === null ? 0 : 1) +
		others.length +
		(type.password === null && record.emailVerifiedAt !== null ? 1 : 0);
	// Removing a former link takes no way to sign in away.
	if (ways === 0 && !isFormerLink(held, record)) {
		throw new SocialError(
			'LAST_SIGN_IN_METHOD',
			"social.unlink: this is the user's only way to sign in — set a password or link another account first",
			{ provider, userId: record.id, userType: record.type },
		);
	}

	if (!(await store.deleteSocialLink(record.id, provider, accountId))) {
		return false;
	}
	await emit(context, 'user.socialUnlinked', record, context.clock.now(), {
		provider,
	});
	return true;
}

/**
 * How many links go through one provider, in the store's partition. A
 * provider with none, or an unknown name, is `0`.
 */
export async function countLinks(
	context: Context,
	query: { readonly provider: string },
): Promise<number> {
	const { provider } = query ?? {};
	if (typeof provider !== 'string') return 0;
	const store = linkStore(context);
	if (store.countSocialLinks === undefined) {
		throw new UnsupportedError(
			'social.countLinks: store.socialLinks does not implement countSocialLinks — use a store that does, or implement the method',
			{ slot: 'socialLinks', operation: 'countSocialLinks' },
		);
	}
	return store.countSocialLinks(provider);
}

/** A user's links, oldest first; none for an unknown user. */
export async function listLinks(
	context: Context,
	user: UserRef,
): Promise<readonly SocialLink[]> {
	const id = refId(user);
	if (!isId(id) || context.store.socialLinks === undefined) return [];
	const records = await context.store.socialLinks.listUserSocialLinks(id);
	return records
		.map(toSocialLink)
		.sort(
			(a, b) =>
				a.linkedAt.getTime() - b.linkedAt.getTime() ||
				a.provider.localeCompare(b.provider),
		);
}
