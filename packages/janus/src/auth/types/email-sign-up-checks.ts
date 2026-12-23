/**
 * The compile-time checks on `signInCode.signUp` and `magicLink.signUp`,
 * intersected into `janus()`'s parameter with the others of `./checks`.
 */

import type { EmailKeyOf, SchemaOf } from './checks';
import type { EmailSignsUp, InputOf, LoginOf } from './inference';

/** The refusal of one block's `signUp`, on its own key, with the reason. */
type Refused<Key extends string, Reason extends string> = {
	readonly [K in Key]: {
		readonly signUp: { readonly [M in Reason]: never };
	};
};

/** A sign-up needs an e-mail, the login to be it, and a schema it alone satisfies. */
type CheckOne<
	Def,
	SchemaKey extends string,
	Key extends 'signInCode' | 'magicLink',
> =
	EmailSignsUp<Def, Key> extends true
		? [EmailKeyOf<Def, SchemaKey>] extends [never]
			? Refused<
					Key,
					`${Key}.signUp needs a type with an e-mail: the schema has no required string "email" field and no \`email\` names one`
				>
			: CheckLogin<Def, SchemaKey, Key> & CheckAlone<Def, SchemaKey, Key>
		: unknown;

type CheckLogin<Def, SchemaKey extends string, Key extends string> = [
	LoginOf<Def>,
] extends [never]
	? unknown
	: [LoginOf<Def>] extends [EmailKeyOf<Def, SchemaKey>]
		? unknown
		: Refused<
				Key,
				`${Key}.signUp needs a type whose login is its e-mail: password.login names another field`
			>;

type CheckAlone<Def, SchemaKey extends string, Key extends string> = [
	{ readonly [K in EmailKeyOf<Def, SchemaKey>]: string },
] extends [InputOf<SchemaOf<Def, SchemaKey>>]
	? unknown
	: Refused<
			Key,
			`${Key}.signUp needs a schema the e-mail alone satisfies: make its other fields optional`
		>;

export type CheckEmailSignUp<Def, SchemaKey extends string> = CheckOne<
	Def,
	SchemaKey,
	'signInCode'
> &
	CheckOne<Def, SchemaKey, 'magicLink'>;
