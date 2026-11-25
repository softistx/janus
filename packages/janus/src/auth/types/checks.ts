/**
 * The checks, as types: what `janus` intersects into its parameter so a wrong
 * configuration is refused on the offending key.
 *
 * Part of what `janus()` takes; `./index` gathers it.
 */

import type {
	MultiTypeConfig,
	PHONE_VERIFIED,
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
import type { InvitedNames } from './invitations-of';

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

/**
 * A type's `phone`: it names a required string field, its schema declares no
 * `phoneVerified`, and a `signUp` needs a schema the number alone satisfies.
 */
type CheckPhone<Def, SchemaKey extends string> = (Def extends {
	readonly phone: infer P extends string;
}
	? {
			readonly phone: CheckName<
				P,
				RequiredStringKeys<OutputOf<SchemaOf<Def, SchemaKey>>>,
				'a required string field'
			>;
		}
	: Def extends { readonly phone: { readonly field: infer F } }
		? {
				readonly phone: {
					readonly field: CheckName<
						F,
						RequiredStringKeys<OutputOf<SchemaOf<Def, SchemaKey>>>,
						'a required string field'
					>;
				};
			} & (Def extends {
				readonly phone: { readonly signUp: true };
			}
				? [{ readonly [K in F & string]: string }] extends [
						InputOf<SchemaOf<Def, SchemaKey>>,
					]
					? unknown
					: {
							readonly phone: {
								readonly signUp: {
									readonly [M in 'phone.signUp needs a schema the phone number alone satisfies: make its other fields optional']: never;
								};
							};
						}
				: unknown)
		: unknown) &
	(Def extends { readonly phone: string | { readonly field: string } }
		? typeof PHONE_VERIFIED extends keyof OutputOf<SchemaOf<Def, SchemaKey>>
			? {
					readonly [K in SchemaKey]: {
						readonly [M in '"phoneVerified" is a field janus sets itself on a type with a phone; rename it']: never;
					};
				}
			: unknown
		: unknown);

/** The checks on one user type: its login, its e-mail, its phone, its field names and its social block. */
type CheckType<Def, SchemaKey extends string> = CheckSocial<Def, SchemaKey> &
	CheckPhone<Def, SchemaKey> &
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

/** `passkeys` needs `secondFactor` (a passkey is only registered beside an active TOTP), unless `firstFactor: true`. */
type CheckPasskeysSecondFactor<C> = 'secondFactor' extends keyof C
	? unknown
	: C extends { readonly passkeys: { readonly firstFactor: true } }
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

/** Why a user type cannot accept an invitation, or `never`: it needs an e-mail, and a password only if its login is that e-mail. */
type InvitedProblem<Def, SchemaKey extends string> = [LoginOf<Def>] extends [
	never,
]
	? [EmailKeyOf<Def, SchemaKey>] extends [never]
		? 'invitations need a user type with an e-mail: the invitation is for an address'
		: never
	: [LoginOf<Def>] extends [EmailKeyOf<Def, SchemaKey>]
		? never
		: 'invitations need a user type with no password, or whose password login is its e-mail: password.login names another field';

/** Whether a listed tuple names a type twice. */
type HasDuplicate<L> = L extends readonly [infer H, ...infer R]
	? H extends R[number]
		? true
		: HasDuplicate<R>
	: false;

/** The refusals about the shape of the list itself: empty, or a repeated name. */
type ListShape<T> = [T] extends [readonly []]
	? 'invitations.type must list at least one user type'
	: HasDuplicate<T> extends true
		? 'invitations.type lists a user type twice'
		: never;

/** Why each listed name is refused, as a union of reasons: `never` when every one can accept. */
type ListedProblems<Users, Names extends string> = Names extends keyof Users
	? InvitedProblem<Users[Names], 'schema'>
	: 'invitations.type: not a user type of this instance';

/** The checks on `invitations`, when the configuration has the block: the user types it makes. */
type CheckInvitations<C> = C extends { readonly invitations: infer I }
	? C extends MultiTypeConfig
		? [I] extends [
				{ readonly type: infer T extends string | readonly string[] },
			]
			? Refuse<ListShape<T> | ListedProblems<C['users'], InvitedNames<T>>>
			: Refuse<'invitations.type must name the user type an invitation makes: this instance has several'>
		: Refuse<InvitedProblem<C, 'user'>>
	: unknown;

/** `'never'` among the `apiKeys` lifetimes needs `apiKeys.service`: only a service key may never expire. */
type CheckApiKeyNever<C> = C extends {
	readonly apiKeys: { readonly lifetimes: readonly (infer L)[] };
}
	? 'never' extends L
		? C extends { readonly apiKeys: { readonly service: object } }
			? unknown
			: {
					readonly apiKeys: {
						readonly lifetimes: {
							readonly [M in "'never' in apiKeys.lifetimes needs apiKeys.service: only a service key never expires"]: never;
						};
					};
				}
		: unknown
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
	CheckApiKeyNever<C> &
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
