/**
 * From a configuration to its types: its user types, their users, their login
 * and e-mail fields, and what their writes take.
 *
 * The helpers without a doc comment are exported for the sibling files only;
 * `./index` does not re-export them.
 *
 * The types derived from a configuration, in which the rest of the surface is
 * written; `./index` gathers them.
 */

import type { MultiTypeConfig, SingleTypeConfig } from '../config';
import type { StandardSchemaV1 } from '../standard-schema';
import type { PhoneProof } from './phone-code';
import type { User } from './user';

export type OutputOf<S> = S extends StandardSchemaV1
	? StandardSchemaV1.InferOutput<S>
	: never;
export type InputOf<S> = S extends StandardSchemaV1
	? StandardSchemaV1.InferInput<S>
	: never;

/** The single-type form, seen as one entry of `users`. */
export type SingleAsType<C extends SingleTypeConfig> = {
	readonly schema: C['user'];
	readonly password: C['password'];
	readonly email: C['email'];
	readonly phone: C['phone'];
	readonly social: C['social'];
	readonly signInCode: C['signInCode'];
	readonly magicLink: C['magicLink'];
};

/** Every user type a configuration declares, by name. */
export type TypesOf<C> = C extends MultiTypeConfig
	? C['users']
	: C extends SingleTypeConfig
		? { readonly user: SingleAsType<C> }
		: never;

/**
 * Every **top-level, required** key of `T` whose value is a string: what a
 * login or an e-mail may name. Required, because a login read from an
 * optional field is a user who may have no way to sign in.
 */
export type RequiredStringKeys<T> = {
	[K in keyof T & string]-?: object extends Pick<T, K>
		? never
		: T[K] extends string
			? K
			: never;
}[keyof T & string];

/** The login field of one user type, or `never` without a password. */
export type LoginOf<Def> = Def extends {
	readonly password: { readonly login: infer L extends string };
}
	? L
	: never;

/**
 * The e-mail field of one user type: the one it names, or `'email'` when the
 * schema has a required string `email` — or `never`, and then the e-mail flows
 * do not exist on it.
 */
export type EmailOf<Def> = Def extends {
	readonly email: infer E extends string;
}
	? E
	: Def extends { readonly schema: infer S }
		? 'email' extends RequiredStringKeys<OutputOf<S>>
			? 'email'
			: never
		: never;

/**
 * The phone field of one user type: the one `phone` names, as a string or as
 * `{ field }` — or `never`, and then the phone flows do not exist on it. A
 * field called `phone` is not enough.
 */
export type PhoneOf<Def> = Def extends {
	readonly phone: infer P extends string;
}
	? P
	: Def extends { readonly phone: { readonly field: infer F extends string } }
		? F
		: never;

/** Whether a number nobody holds signs up on its first code: `phone: { signUp: true }`. */
export type PhoneSignsUp<Def> = Def extends {
	readonly phone: { readonly signUp: true };
}
	? true
	: false;

/**
 * Whether an address nobody holds signs up on its first code or link:
 * `signInCode: { signUp }`, `magicLink: { signUp }` — `true` or a function.
 */
export type EmailSignsUp<
	Def,
	Key extends 'signInCode' | 'magicLink',
> = Def extends {
	readonly [K in Key]: { readonly signUp: infer V };
}
	? [V] extends [false | undefined]
		? false
		: true
	: false;

export type UserOfType<Name extends string, Def> = Def extends {
	readonly schema: infer S;
}
	? [PhoneOf<Def>] extends [never]
		? User<Name, OutputOf<S>>
		: User<Name, OutputOf<S>> & PhoneProof
	: never;

/** Every user of a configuration: a union discriminated by `type`. */
export type UserOf<C> = {
	[K in keyof TypesOf<C> & string]: UserOfType<K, TypesOf<C>[K]>;
}[keyof TypesOf<C> & string];

/** What `create`, `signUp` and `update` take for one user type. */
export type FieldsInput<Def> = Def extends { readonly schema: infer S }
	? InputOf<S>
	: never;
