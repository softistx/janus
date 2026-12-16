/**
 * Reading a reset token without spending it: who it was issued to, or nobody.
 * What `resetPassword.inspect` answers, and what `confirm`'s `beforeConfirm`
 * runs on.
 */

import { UnsupportedError } from '../../errors/janus-error';
import { normalizeEmail, type ResolvedType } from '../config';
import { type Context, emailOf, findRecord } from '../context';
import type { UserRecord } from '../port/types';
import { hashSecret } from '../secrets';

/** The user a usable reset token was issued to, and their type. */
export interface InspectedReset {
	readonly user: UserRecord;
	readonly type: ResolvedType;
}

/**
 * Reads `secret`'s reset token as it is and answers its user, or `null` for a
 * token `confirm` would refuse: none, spent, lapsed, a user gone since or of
 * another type, a type with no password (or, at the root, no e-mail), an
 * e-mail the user no longer has. One answer for all of them, so it tells
 * nothing about who exists. `asked` is the type whose flow was called, or null
 * at the root. Writes nothing.
 */
export async function inspectReset(
	context: Context,
	asked: ResolvedType | null,
	secret: string,
	where: string,
): Promise<InspectedReset | null> {
	const find = context.store.tokens.findToken;
	if (find === undefined) {
		throw new UnsupportedError(
			`${where}: store.tokens does not implement the optional findToken — a token cannot be read without spending it`,
			{ slot: 'tokens', operation: 'findToken' },
		);
	}
	const token = await find.call(
		context.store.tokens,
		hashSecret(secret),
		'resetPassword',
	);
	if (
		token === null ||
		token.spentAt !== null ||
		token.expiresAt.getTime() <= context.clock.now().getTime()
	) {
		return null;
	}
	const user = await findRecord(context, token.userId, asked?.name ?? null);
	const type = asked ?? context.config.types.get(user?.type ?? '');
	if (user === null || type === undefined) return null;
	// A type with no password has no reset.
	if (type.password === null) return null;
	const email = emailOf(type, user.fields);
	if (email === null || normalizeEmail(email) !== normalizeEmail(token.address))
		return null;
	return { user, type };
}
