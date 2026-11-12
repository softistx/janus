/**
 * What `janus(config)` answers: the shared surface and one `TypeApi` per
 * user type, from the configuration's own shape.
 *
 * Part of what `janus()` hands back; `./index` gathers it.
 */

import type { JanusConfig, MultiTypeConfig, SingleTypeConfig } from '../config';
import type { ApiKeysOf } from './api-keys-of';
import type { AvatarApi } from './avatar';
import type { AnyTypeChangeEmailApi } from './change-email';
import type {
	EmailOf,
	LoginOf,
	SingleAsType,
	UserOf,
	UserOfType,
} from './inference';
import type { InvitationsOf } from './invitations-of';
import type { AnyTypeResetPasswordApi } from './reset-password';
import type { SharedApi } from './shared-api';
import type { SocialOf } from './social';
import type { TypeApi } from './type-api';
import type { AnyTypeVerifyEmailApi } from './verify-email';

/**
 * Whether a configuration may turn the second factor on. **A key that is
 * there at all counts**, optional or not: a `secondFactor` set from the
 * environment may be on at run time, and `signIn` must be typed for it.
 */
type TwoFactorOf<C> = 'secondFactor' extends keyof C ? true : false;

/** Whether a configuration may turn passkeys on, counted like {@link TwoFactorOf}. */
type PasskeysOf<C> = 'passkeys' extends keyof C
	? C extends { readonly passkeys: { readonly firstFactor: true } }
		? 'first'
		: true
	: false;

/**
 * The users of the types that have an e-mail, which `verifyEmail.confirm` and
 * `changeEmail.confirm` at the root of several types answer; nothing when no
 * type has one.
 */
type EmailUsers<C extends MultiTypeConfig> = {
	[K in keyof C['users'] & string]: [EmailOf<C['users'][K]>] extends [never]
		? never
		: UserOfType<K, C['users'][K]>;
}[keyof C['users'] & string];

/**
 * The users of the types that have both a login and an e-mail, as `TypeApi`
 * gates `ResetPasswordApi`: the ones `resetPassword.confirm` at the root
 * answers; nothing when no type has both.
 */
type ResetPasswordUsers<C extends MultiTypeConfig> = {
	[K in keyof C['users'] & string]: [LoginOf<C['users'][K]>] extends [never]
		? never
		: [EmailOf<C['users'][K]>] extends [never]
			? never
			: UserOfType<K, C['users'][K]>;
}[keyof C['users'] & string];

/** What `janus(config)` answers. */
export type Janus<C extends JanusConfig> = SharedApi<UserOf<C>> &
	ApiKeysOf<C> &
	InvitationsOf<C> &
	SocialOf<C, TwoFactorOf<C>> &
	(C extends MultiTypeConfig
		? {
				readonly [K in keyof C['users'] & string]: TypeApi<
					K,
					C['users'][K],
					TwoFactorOf<C>,
					PasskeysOf<C>
				>;
			} & AvatarApi<UserOf<C>> &
				([EmailUsers<C>] extends [never]
					? unknown
					: AnyTypeChangeEmailApi<EmailUsers<C>> &
							AnyTypeVerifyEmailApi<EmailUsers<C>>) &
				([ResetPasswordUsers<C>] extends [never]
					? unknown
					: AnyTypeResetPasswordApi<ResetPasswordUsers<C>>)
		: C extends SingleTypeConfig
			? TypeApi<'user', SingleAsType<C>, TwoFactorOf<C>, PasskeysOf<C>>
			: never);
