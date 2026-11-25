/**
 * `authenticate`: the user and the session a request presents, or `null` for
 * anonymous — and the renewal of a session used past its `renewAfter`.
 */

import { authenticateKey, isKeyShaped } from '../api-keys/authenticate-key';
import type { ResolvedType } from '../config';
import { type AnyUser, type Context, toUser } from '../context';
import type { SessionRecord } from '../port/types';
import type { Principal, RequestLike, ServiceKeyAuthenticated } from '../types';
import { toSession } from './open-session';
import { presentedCredential } from './presented-token';
import { absoluteEnd, standingSession } from './standing';

/** Answers the user and the session `request` presents, or `null` for anonymous. */
export async function authenticate(
	context: Context,
	request: RequestLike,
	options?: {
		readonly type?: string;
		readonly apiKey?: boolean;
		readonly service?: boolean;
	},
): Promise<Principal<AnyUser> | ServiceKeyAuthenticated | null> {
	const { store, clock, config } = context;

	const settings = config.apiKeys;
	if (
		options?.apiKey === true &&
		(settings === null || context.apiKeys === null)
	) {
		throw new TypeError(
			'authenticate: apiKey: true needs janus({ apiKeys }) — no API keys are configured',
		);
	}
	if (settings !== null && context.apiKeys !== null) {
		const presented = presentedCredential(request, config.cookie.name);
		// A key-shaped credential is a key, never a session: it is accepted
		// only where the caller asked, and only from `Authorization: Bearer` —
		// in the cookie or `X-Session-Token` it is anonymous, with the option too.
		if (presented !== null && isKeyShaped(settings.prefix, presented.token)) {
			return options?.apiKey === true && presented.from === 'authorization'
				? authenticateKey(context, context.apiKeys, presented.token, options)
				: null;
		}
	}

	// Lapsed, revoked, or gone: anonymous.
	const presented = await standingSession(context, request);
	if (presented === null) return null;
	const { token, session, user } = presented;
	const now = clock.now().getTime();

	// A user gone, inactive, or of another type than asked for is
	// anonymous: the session stands, and proves nothing here.
	if (
		user === null ||
		!user.active ||
		(options?.type !== undefined && user.type !== options.type)
	) {
		return null;
	}

	const type = config.types.get(user.type);
	if (type === undefined || !renewalDue(type, session, now)) {
		return {
			via: 'session',
			user: toUser(context, user),
			session: toSession(session),
			token,
			renewed: false,
		};
	}

	// Renewal never goes past the absolute cap: a session already at it has
	// nothing to extend, and is not written again on every call.
	const end = absoluteEnd(type, session);
	const renewedTo = Math.min(
		now + type.lifespanMs,
		end ?? Number.POSITIVE_INFINITY,
	);
	if (renewedTo <= session.expiresAt.getTime()) {
		return {
			via: 'session',
			user: toUser(context, user),
			session: toSession(session),
			token,
			renewed: false,
		};
	}

	const extended = await store.sessions.extendSession(
		session.id,
		new Date(renewedTo),
		new Date(now),
	);
	// Revoked between the read and the renewal: anonymous, and never
	// brought back.
	if (extended === null) return null;
	return {
		via: 'session',
		user: toUser(context, user),
		session: toSession(extended),
		token,
		renewed: true,
	};
}

/**
 * Whether a session is renewed now: once `renewAfter` has passed since it
 * was opened or last renewed — the lifespan minus what is left — so a busy
 * session is written at most once per period.
 */
function renewalDue(
	type: ResolvedType,
	session: SessionRecord,
	now: number,
): boolean {
	return (
		type.renewAfterMs !== null &&
		type.lifespanMs - (session.expiresAt.getTime() - now) >= type.renewAfterMs
	);
}
