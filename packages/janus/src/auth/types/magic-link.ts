/**
 * What a user type with an e-mail answers besides: signing in with a link
 * sent to it.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { IssuedToken } from './email-flows';
import type { PreparedRequest } from './prepared';
import type { SignedIn, SignInOptions } from './sign-in';

/**
 * Signing in with a link sent to the user's e-mail, no password needed —
 * a sign-in code with nothing to type.
 *
 * `Answer` is `SignInResult` when the type may have a second factor: the
 * link proves the e-mail, and an active factor is still asked for.
 *
 * With `magicLink.signUp`, `Holder` is `U | null` — an address nobody holds
 * is sent a link too — and `Answer` says whether the user was `created`.
 */
export interface MagicLinkApi<U, Answer = SignedIn<U>, Holder = U> {
	readonly magicLink: {
		/**
		 * Whether magic-link sign-in is on (`janus({ magicLink: { enabled } })`,
		 * `true` when absent). Read it to hide the button; when `false`,
		 * `request`, `prepare` and `confirm` refuse with `MAGIC_LINK_DISABLED`.
		 */
		readonly enabled: boolean;
		/**
		 * Issues a link's token for the user of this type holding this e-mail,
		 * or answers `null` when there is none, or they are inactive. With
		 * `magicLink.signUp`, an address nobody holds is issued one too
		 * (`user: null`) and nothing is written until it is confirmed; `null`
		 * is then an inactive holder, or what is no address. **Never
		 * tell the visitor which**: answer the same page either way, and in the
		 * same time — send the e-mail off the request's path.
		 *
		 * Put `token` in a link to a page of yours, and **only in the e-mail**.
		 * The user's earlier links are spent: only the last one sent works —
		 * unless `magicLink.live` is `'all'`, where each works until one of
		 * them signs the user in.
		 * **Throttled per address**, whether anybody holds it or not: past
		 * five requests in 10 minutes (`janus({ mail: { throttle } })`),
		 * `MAIL_THROTTLED` with `retryAfter`, and no token. Rate-limit it per
		 * client too: one client can ask for many addresses.
		 */
		request(
			email: string,
		): Promise<(IssuedToken & { readonly user: Holder }) | null>;
		/**
		 * `request` in two steps, for an application that sends the link off
		 * the visitor's request: counts the address — `MAIL_THROTTLED` with
		 * `retryAfter` past the limit, to show the visitor now — and looks
		 * nobody up, so it takes the same time for any address. `send()` on
		 * the answer does the rest, once, and answers what `request` does.
		 */
		prepare(
			email: string,
		): Promise<PreparedRequest<IssuedToken & { readonly user: Holder }>>;
		/**
		 * Spends the link's token, marks the e-mail verified — the link reached
		 * the inbox — and signs the user in. **An e-mail proved for the first
		 * time drops the password, the second factor and the avatar, and signs out every
		 * session** before the new one opens: whoever registered the address
		 * without its inbox keeps nothing, and no factor is asked for. An
		 * e-mail already verified changes nothing.
		 *
		 * With `magicLink.signUp`, the link of an address nobody held **creates
		 * the user**, its e-mail proved (`created: true`) — unless the
		 * application's `signUp` refuses: `TOKEN_UNKNOWN`.
		 *
		 * **Call it from a `POST`**, never from the `GET` of the link: a mail
		 * scanner that opens the link would spend it. An unknown, spent or
		 * lapsed token is `TOKEN_UNKNOWN`, `TOKEN_SPENT` or `TOKEN_EXPIRED`;
		 * `TOKEN_SPENT` too, for a link sent to the user, once `update` or
		 * `changeEmail.confirm` moved the e-mail (`TOKEN_STALE` for an address written outside janus, or a write
		 * that raced the request or the confirmation); an inactive user is
		 * `USER_INACTIVE`. The first call spends the token, whether it signs
		 * in or is refused.
		 */
		confirm(token: string, options?: SignInOptions): Promise<Answer>;
	};
}
