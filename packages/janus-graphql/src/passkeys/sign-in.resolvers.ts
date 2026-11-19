/** The resolvers of the first-factor sign-in SDL, added by `passkeyResolvers({ firstFactor: true })`. */

import { deviceOf } from '../device';
import { rethrown } from '../errors';
import { noStoreOf } from '../renewal';
import { requestOf } from '../surface/request';
import { signedInAnswer } from '../surface/signed-in';
import type { Deps } from './deps';
import type { PasskeyFirstFactorTypeApi } from './first-factor.types';
import { jsonOf } from './shape';
import type { AnyUser, PasskeyResolvers } from './types';

type Queries = PasskeyResolvers['Query'];
type Mutations = PasskeyResolvers['Mutation'];

/**
 * `Query.passkeySignInOptions` (with `firstFactor`): the options for
 * `navigator.credentials.get`, with no credential named, and a challenge.
 */
export function passkeySignInOptions({
	bound,
}: Deps): NonNullable<Queries['passkeySignInOptions']> {
	return async (_, __, ctx) => {
		// Present: this resolver exists only with `firstFactor`, which binds it.
		const first = (await bound(ctx)).first as PasskeyFirstFactorTypeApi;
		const made = await first.passkeys.signInOptions().then(undefined, rethrown);
		// The challenge is single-use: no cache keeps it.
		noStoreOf(ctx);
		return {
			options: JSON.stringify(made.options),
			challenge: made.challenge,
			expiresAt: made.expiresAt.toISOString(),
		};
	};
}

/**
 * `Mutation.passkeySignIn` (with `firstFactor`): redeems the challenge with
 * the browser's assertion and opens a session with the passkey alone; sets
 * the session cookie, or answers its token with `answerToken`; with `device`,
 * tracks the device and sets its cookie. `signInGuard` runs before the
 * session exists and can refuse.
 */
export function passkeySignIn({
	bound,
	answerToken,
	device,
	signInGuard,
}: Deps): NonNullable<Mutations['passkeySignIn']> {
	return async (_, { challenge, assertion }, ctx) => {
		const { auth, first: held } = await bound(ctx);
		const first = held as PasskeyFirstFactorTypeApi;
		const request = requestOf(ctx, 'passkeyResolvers');
		const parsed = jsonOf(assertion, 'assertion');
		const guard =
			signInGuard === undefined
				? undefined
				: (user: AnyUser) => signInGuard(user, ctx);
		const done = await first.passkeys
			.signIn(challenge, parsed, {
				...(device === undefined ? {} : { device: deviceOf(request, device) }),
				...(guard === undefined ? {} : { guard }),
			})
			.then(undefined, rethrown);
		return signedInAnswer({ auth, answerToken, device }, request, done);
	};
}
