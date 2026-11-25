/**
 * The compile-time checks on a user type's `phone`, intersected into
 * `janus()`'s parameter with the others of `./checks`.
 */

import type { PHONE_VERIFIED } from '../config';
import type { CheckName, SchemaOf } from './checks';
import type { InputOf, OutputOf, RequiredStringKeys } from './inference';

/**
 * A type's `phone`: it names a required string field, its schema declares no
 * `phoneVerified`, and a `signUp` needs a schema the number alone satisfies.
 */
export type CheckPhone<Def, SchemaKey extends string> = (Def extends {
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
