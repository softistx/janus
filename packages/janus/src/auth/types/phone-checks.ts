/**
 * The compile-time checks on a user type's `phone`, intersected into
 * `janus()`'s parameter with the others of `./checks`.
 */

import type { PHONE_VERIFIED } from '../config';
import type { CheckName, SchemaOf } from './checks';
import type { InputOf, OutputOf } from './inference';

/**
 * Every top-level key of `T` whose value is a string, required or optional:
 * what a phone may name. Optional, because on a type with an e-mail a user
 * may have no number — and an unproved one is detached by a first proof.
 */
type StringKeys<T> = {
	[K in keyof T & string]-?: [Exclude<T[K], undefined>] extends [never]
		? never
		: Exclude<T[K], undefined> extends string
			? K
			: never;
}[keyof T & string];

/**
 * A type's `phone`: it names a string field (optional allowed), its schema declares no
 * `phoneVerified`, and a `signUp` needs a schema the number alone satisfies.
 */
export type CheckPhone<Def, SchemaKey extends string> = (Def extends {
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
