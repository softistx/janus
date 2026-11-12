/**
 * The standing session a request presents — one rule for `authenticate` and
 * `stepUp.confirm`, so the two never disagree on what "signed in" means.
 */

import type { ResolvedType } from '../config';
import type { Context } from '../context';
import type { SessionRecord, UserRecord } from '../port/types';
import { hashSecret } from '../secrets';
import type { RequestLike } from '../types';
import { presentedToken } from './presented-token';

/**
 * A standing session, the session token that presented it, and its user —
 * `null` when the user is gone, which the caller decides what to make of.
 */
export interface Presented {
	readonly token: string;
	readonly session: SessionRecord;
	readonly user: UserRecord | null;
}

/**
 * When a session's absolute cap falls, in epoch milliseconds — `null` for a
 * type without one. Counted from the session's creation, whatever its use.
 */
export function absoluteEnd(
	type: ResolvedType | undefined,
	session: SessionRecord,
): number | null {
	return type?.absoluteMs == null
		? null
		: session.createdAt.getTime() + type.absoluteMs;
}

/** Whether `session` is past its type's absolute cap at `now`. */
export function pastAbsolute(
	type: ResolvedType | undefined,
	session: SessionRecord,
	now: number,
): boolean {
	const end = absoluteEnd(type, session);
	return end !== null && end <= now;
}

/**
 * Answers the session `request` presents, with its token — or `null` when
 * none stands: no token, or a session gone, revoked, lapsed or past its
 * type's absolute cap. Expiry is decided here, against the context's clock:
 * a store may still hold a session past its term.
 */
export async function standingSession(
	context: Context,
	request: RequestLike,
): Promise<Presented | null> {
	const token = presentedToken(request, context.config.cookie.name);
	if (token === null) return null;

	const session = await context.store.sessions.findSessionByTokenHash(
		hashSecret(token),
	);
	const now = context.clock.now().getTime();
	if (
		session === null ||
		session.revokedAt !== null ||
		session.expiresAt.getTime() <= now
	) {
		return null;
	}

	const user = await context.store.users.findUser(session.userId);
	const type = user === null ? undefined : context.config.types.get(user.type);
	return pastAbsolute(type, session, now) ? null : { token, session, user };
}
