/**
 * Freshness: whether the request's session proved who it is recently enough
 * — the check `@fresh` runs before a field, and `requireFresh()` in a
 * resolver. Both are `@softistx/janus`'s `assertFresh`, on the clock given to
 * `useJanus({ clock })`.
 */

import {
	assertFresh,
	type Duration,
	type Principal,
	parseDuration,
	type ServiceKeyAuthenticated,
	type Session,
} from '@softistx/janus';
import { clockOf, janusOf } from './context';
import { denial, rethrown } from './errors';

/**
 * The request's session, once it proved who it is less than `maxAgeMs` ago
 * — or a denial: `UNAUTHENTICATED` 401 for an anonymous request,
 * `STEP_UP_REQUIRED` 403 for an older session or, under `apiKey: true`, an
 * API key (which has no session and is never fresh). A store that cannot answer is
 * `SERVICE_UNAVAILABLE` 503, never either of them.
 */
export async function freshSession(
	janus: {
		session(): Promise<Session | null>;
		principal?(): Promise<
			Principal<{ readonly id: string }> | ServiceKeyAuthenticated | null
		>;
	},
	maxAgeMs: number,
): Promise<Session> {
	// With `apiKey: true`, ask who the request is: a key has no session, and
	// is refused `STEP_UP_REQUIRED` (reason `apiKey`), not called anonymous.
	const subject =
		typeof janus.principal === 'function'
			? await janus.principal().then(undefined, rethrown)
			: await janus.session().then(undefined, rethrown);
	if (subject === null) throw denial('UNAUTHENTICATED');
	try {
		assertFresh(
			subject as Principal<{ readonly id: string }>,
			maxAgeMs,
			clockOf(janus),
		);
	} catch (error) {
		rethrown(error);
	}
	return 'via' in subject ? (subject.session as Session) : subject;
}

/**
 * The request's session, once it proved who it is less than `maxAge` ago —
 * signed in, or confirmed since by `auth.stepUp.confirm` — or a denial:
 * `UNAUTHENTICATED` 401 for an anonymous request, `STEP_UP_REQUIRED` 403 for
 * an older session, which tells the client to ask for a step-up.
 *
 * ```ts
 * await requireFresh(ctx, '10m'); // before changing the e-mail
 * ```
 *
 * `maxAge` is a duration with its unit — `'10m'`, `'600s'` — never a bare
 * number, which `@softistx/janus` reads as milliseconds where `@fresh` reads
 * seconds: a `TypeError`, as any other malformed duration.
 */
export async function requireFresh(
	ctx: {
		readonly janus: {
			user(): Promise<unknown>;
			session(): Promise<Session | null>;
			principal?(): Promise<
				Principal<{ readonly id: string }> | ServiceKeyAuthenticated | null
			>;
		};
	},
	maxAge: Exclude<Duration, number>,
): Promise<Session> {
	if (typeof maxAge !== 'string') {
		throw new TypeError(
			"requireFresh(): maxAge is a duration with its unit, such as '10m' — a bare number would be milliseconds, where @fresh reads seconds",
		);
	}
	const maxAgeMs = parseDuration(maxAge, 'requireFresh(): maxAge');
	return freshSession(janusOf(ctx, 'requireFresh()'), maxAgeMs);
}
