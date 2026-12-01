/**
 * The compile-time checks on a user type's `phone`, intersected into
 * `janus()`'s parameter with the others of `./checks`.
 */

import type { PHONE_VERIFIED } from '../config';
import type { CheckName, EmailKeyOf, SchemaOf } from './checks';
import type { InputOf, OutputOf, RequiredStringKeys } from './inference';

/**
 * Every top-level key of `T` whose value is a string, required or optional:
 * what a phone may name. Optional, because on a type with an e-mail a user
 * may have no number — and an unproved one is detached by a first proof.
 */
export type StringKeys<T> = {
	[K in keyof T & string]-?: [Exclude<T[K], undefined>] extends [never]
		? never
		: Exclude<T[K], undefined> extends string
			? K
			: never;
}[keyof T & string];

/**
 * A type's `phone`: it names a string field (optional allowed), its schema declares no
 * `phoneVerified`, a `signUp` needs a schema the number alone satisfies, and
 * beside an e-mail the field is optional: the other channel's first proof
 * must be able to detach an unproved number.
 */
/** The phone field a type names, as a string or as `{ field }`. */
type PhoneFieldOf<Def> = Def extends { readonly phone: infer P extends string }
	? P
	: Def extends { readonly phone: { readonly field: infer F extends string } }
		? F
		: never;

/**
 * Beside an e-mail, a required phone field is refused on `phone` — except on
 * a type that signs numbers up: its phone is the account's anchor and its
 * e-mail the optional one, which a first proof of the phone detaches.
 */
type CheckPhoneBesideEmail<Def, SchemaKey extends string> = [
	PhoneFieldOf<Def>,
] extends [never]
	? unknown
	: Def extends { readonly phone: { readonly signUp: true } }
		? unknown
		: [EmailKeyOf<Def, SchemaKey>] extends [never]
			? unknown
			: PhoneFieldOf<Def> extends RequiredStringKeys<
						OutputOf<SchemaOf<Def, SchemaKey>>
					>
				? {
						readonly phone: {
							readonly [M in "beside an e-mail the phone field must be optional: an unproved number is detached by the e-mail's first proof"]: never;
						};
					}
				: unknown;

export type CheckPhone<Def, SchemaKey extends string> = CheckPhoneBesideEmail<
	Def,
	SchemaKey
> &
	(Def extends {
		readonly phone: infer P extends string;
	}
		? {
				readonly phone: CheckName<
					P,
					StringKeys<OutputOf<SchemaOf<Def, SchemaKey>>>,
					'a string field'
				>;
			}
		: Def extends { readonly phone: { readonly field: infer F } }
			? {
					readonly phone: {
						readonly field: CheckName<
							F,
							StringKeys<OutputOf<SchemaOf<Def, SchemaKey>>>,
							'a string field'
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
