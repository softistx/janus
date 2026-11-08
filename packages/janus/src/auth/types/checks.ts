/**
 * The checks, as types: what `janus` intersects into its parameter so a wrong
 * configuration is refused on the offending key.
 *
 * Part of what `janus()` takes; `./index` gathers it.
 */

import type {
	MultiTypeConfig,
	RESERVED_FIELDS,
	RESERVED_TYPES,
	UserSchema,
} from '../config';
import type {
	InputOf,
	LoginOf,
	OutputOf,
	RequiredStringKeys,
} from './inference';

/**
 * Makes a value that names no key of `Keys` unassignable, and says why on that
 * key.
 *
 * The reason is the **key** of an object type, and the valid names its value.
 * A string-literal message would not survive: `'emial' & 'message'` reduces to
 * `never`, which collapses the whole object and loses the sentence — measured
 * while writing `from` in the first surface. A string intersected with an
 * object does not reduce, so the compiler prints both.
 */
type CheckName<V, Keys extends string, What extends string> = [V] extends [Keys]
	? unknown
	: {
			readonly [K in `"${V & string}" is not ${What}; name one of`]: Keys;
		};

type Reserved<S> = Extract<keyof OutputOf<S>, (typeof RESERVED_FIELDS)[number]>;

/** The e-mail field of a type being checked: the one `email` names, or `'email'` when the schema has it. */
type EmailKeyOf<Def, SchemaKey extends string> = Def extends {
	readonly email: infer E extends string;
}
	? E
	: 'email' extends RequiredStringKeys<OutputOf<SchemaOf<Def, SchemaKey>>>
		? 'email'
		: never;

/** A type's `social` block: it needs an e-mail, and a `signUp` needs the e-mail to be the login and to answer the type's fields. */
type CheckSocial<Def, SchemaKey extends string> = Def extends {
	readonly social: infer S;
}
	? ([EmailKeyOf<Def, SchemaKey>] extends [never]
			? {
					readonly social: {
						readonly [M in 'social needs an e-mail: the schema has no required string "email" field and no `email` names one']: never;
					};
				}
			: unknown) &
			(S extends {
				readonly signUp: (...args: never[]) => infer R;
			}
				? CheckSignUp<Def, SchemaKey, R>
				: unknown)
	: unknown;

/** `social.signUp`: only where the login is the e-mail, answering the type's fields. */
type CheckSignUp<Def, SchemaKey extends string, R> = ([LoginOf<Def>] extends [
	never,
]
	? unknown
	: [LoginOf<Def>] extends [EmailKeyOf<Def, SchemaKey>]
		? unknown
		: {
				readonly social: {
					readonly signUp: {
						readonly [M in 'social.signUp needs a type whose login is its e-mail: password.login names another field']: never;
					};
				};
			}) &
	([Awaited<R>] extends [InputOf<SchemaOf<Def, SchemaKey>>]
		? unknown
		: {
				readonly social: {
					readonly signUp: {
						readonly [M in "social.signUp must answer the type's fields, as its schema reads them"]: never;
					};
				};
			});

/** The checks on one user type: its login, its e-mail, its field names and its social block. */
type CheckType<Def, SchemaKey extends string> = CheckSocial<Def, SchemaKey> &
	(Def extends {
		readonly password: { readonly login: infer L };
	}
		? {
				readonly password: {
					readonly login: CheckName<
						L,
						RequiredStringKeys<OutputOf<SchemaOf<Def, SchemaKey>>>,
						'a required string field'
					>;
				};
			}
		: unknown) &
	(Def extends {
		readonly password: { readonly requireVerifiedEmail: true };
	}
		? [EmailKeyOf<Def, SchemaKey>] extends [never]
			? {
					readonly password: {
						readonly requireVerifiedEmail: {
							readonly [M in 'requireVerifiedEmail needs an e-mail: the schema has no required string "email" field and no `email` names one']: never;
						};
					};
				}
			: unknown
		: unknown) &
	(Def extends { readonly email: infer E }
		? {
				readonly email: CheckName<
					E,
					RequiredStringKeys<OutputOf<SchemaOf<Def, SchemaKey>>>,
					'a required string field'
				>;
			}
		: unknown) &
	([Reserved<SchemaOf<Def, SchemaKey>>] extends [never]
		? unknown
		: {
				readonly [K in SchemaKey]: {
					readonly [M in `"${Reserved<SchemaOf<Def, SchemaKey>> & string}" is a field janus sets itself; rename it`]: never;
				};
			});

type SchemaOf<Def, SchemaKey extends string> = Def extends {
	readonly [K in SchemaKey]: infer S extends UserSchema;
}
	? S
	: never;

/** `passkeys` needs `secondFactor` (a passkey is only registered beside an active TOTP). */
type CheckPasskeysSecondFactor<C> = 'secondFactor' extends keyof C
	? unknown
	: {
			readonly passkeys: {
				readonly [M in 'passkeys needs secondFactor: a passkey is only registered beside an active TOTP']: never;
			};
		};

/** `passkeys` needs a store with a `passkeys` slot: the type of `store` must name it. */
type CheckPasskeysSlot<C> = C extends { readonly store: infer S }
	? 'passkeys' extends keyof S
		? unknown
		: {
				readonly passkeys: {
					readonly [M in 'passkeys needs store.passkeys: the store given has no passkeys slot']: never;
				};
			}
	: unknown;

/** The checks on `passkeys`, when the configuration has the block. */
type CheckPasskeys<C> = C extends { readonly passkeys: unknown }
	? CheckPasskeysSecondFactor<C> & CheckPasskeysSlot<C>
	: unknown;

/** The refusal `invitations` carries, on its own key, with the reason as the key of an object type. */
type Refuse<Reason extends string> = {
	readonly invitations: { readonly [M in Reason]: never };
};

/** A user type an invitation can make: it signs in with a password whose login is its e-mail. */
type CheckInvited<Def, SchemaKey extends string> = [LoginOf<Def>] extends [
	never,
]
	? Refuse<'invitations need a user type with a password: the invitee chooses one'>
	: [LoginOf<Def>] extends [EmailKeyOf<Def, SchemaKey>]
		? unknown
		: Refuse<'invitations need a user type whose password login is its e-mail: password.login names another field'>;

/** The checks on `invitations`, when the configuration has the block: the user type it makes. */
type CheckInvitations<C> = C extends { readonly invitations: infer I }
	? C extends MultiTypeConfig
		? [I] extends [{ readonly type: infer T extends string }]
			? [T] extends [keyof C['users']]
				? CheckInvited<C['users'][T], 'schema'>
				: Refuse<'invitations.type: not a user type of this instance'>
			: Refuse<'invitations.type must name the user type an invitation makes: this instance has several'>
		: CheckInvited<C, 'user'>
	: unknown;

/**
 * The compile-time checks `janus` intersects into its parameter.
 *
 * `janus` infers its argument, so an excess-property check never fires;
 * intersecting `C & Checked<C>` makes a wrong value unassignable **on the
 * offending key**, with the reason as the type the compiler prints. The pattern
 * is measured in `nxgt-data/packages/mongo-kit/src/config/types.ts`.
 */
export type Checked<C> = CheckPasskeys<C> &
	CheckInvitations<C> &
	(C extends MultiTypeConfig
		? {
				readonly users: {
					readonly [K in keyof C['users']]: K extends (typeof RESERVED_TYPES)[number]
						? {
								readonly [M in `"${K & string}" cannot name a user type: janus() answers a method of that name`]: never;
							}
						: CheckType<C['users'][K], 'schema'>;
				};
			}
		: CheckType<C, 'user'>);
