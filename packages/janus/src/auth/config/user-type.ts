/**
 * One user type, as `janus()` takes it: its schema, how it signs in, and how
 * long its sessions live.
 */

import type { Duration } from '../../time/duration';
import type { StandardSchemaV1 } from '../standard-schema';
import type { EmailSignUpConfig } from './email-sign-up-config';
import type { PasswordConfig } from './password-config';
import type { SocialConfig } from './social-config';

/**
 * What a user schema may produce: JSON, where an object property may also be
 * `undefined` — which is what every validator's optional field produces.
 *
 * The core drops an `undefined` property before a store sees the fields, so the
 * port stays strict JSON: an optional field left out is **absent** in the
 * store, and reads back absent, which the schema's output type already allows.
 */
export type FieldsJson =
	| string
	| number
	| boolean
	| null
	| readonly FieldsJson[]
	| { readonly [key: string]: FieldsJson | undefined };

/**
 * A user type's schema: any Standard Schema — Zod 4, Valibot, ArkType — whose
 * output is an object of JSON. A `Date` round-trips through one store and not
 * the next, so a schema that produces one is refused at compile time.
 */
export type UserSchema = StandardSchemaV1<
	unknown,
	{ readonly [key: string]: FieldsJson | undefined }
>;

/** How long a session lives, and when it is renewed. */
export interface SessionConfig {
	/** `'7d'` when absent. */
	readonly lifespan?: Duration;
	/**
	 * `authenticate` renews a session once this much has passed since it was
	 * opened or last renewed — a sliding session, written at most once per
	 * period. `'1d'` when absent; `false` for a fixed lifespan.
	 */
	readonly renewAfter?: Duration | false;
	/**
	 * An absolute cap on a session's life, counted from when it was opened:
	 * past it the session is refused (anonymous) however recently it was used,
	 * and no renewal extends it beyond. A session opened with a `lifespan`
	 * longer than the cap ends at the cap. Absent, no cap: a sliding session
	 * lives as long as it is used. Must be greater than zero.
	 */
	readonly absolute?: Duration;
}

/**
 * A user type identified by a phone number: the field that holds it, and
 * whether a number nobody holds yet signs up on its first code.
 */
export interface PhoneConfig {
	/** The field holding the number: a required string, stored, looked up and sent to in E.164. */
	readonly field: string;
	/**
	 * `true`: `phoneCode.request` issues a code for a number nobody of this
	 * type holds, and `phoneCode.confirm` creates its user from
	 * `{ [field]: phone }` — the schema must accept the number alone. `false`
	 * when absent: `request` answers `null` for nobody.
	 */
	readonly signUp?: boolean;
}

/** One user type: its schema, and how it signs in. */
export interface UserTypeConfig {
	readonly schema: UserSchema;
	readonly password?: PasswordConfig;
	/**
	 * The field holding the user's e-mail, which `verifyEmail` and
	 * `resetPassword` send to. `'email'` when absent — and when the schema has
	 * no required string `email` either, those two flows do not exist on the
	 * type.
	 */
	readonly email?: string;
	/**
	 * The field holding the user's phone number, or a {@link PhoneConfig}: the
	 * type then has `phoneCode`, a sign-in by a code the application sends to
	 * the number, and its users a `phoneVerified`. The number is a login of the
	 * type, unique, and kept in E.164 — `create` and `update` write it so; a user whose number is in no
	 * international form is `USER_INVALID`. Needs a users store that keeps the
	 * proof (`store.users.phoneProof`). Absent, the type has no phone flows —
	 * a field called `phone` is not enough.
	 */
	readonly phone?: string | PhoneConfig;
	/**
	 * The field holding the user's display name, which `list` and `count`
	 * search with `namePrefix`. `'name'` when absent. A user whose schema leaves
	 * the field out, or holds anything but a string there, has no name to
	 * search: `namePrefix` never finds them.
	 */
	readonly displayName?: string;
	readonly session?: SessionConfig;
	/**
	 * Social sign-in and linking, for a type with an e-mail field. Absent, the
	 * type has no social flows. Needs `store.socialLinks` — `janus()` throws a
	 * `TypeError` naming the type without it.
	 */
	readonly social?: SocialConfig;
	/**
	 * Signing up by an e-mailed code: `{ signUp }`. With several user types it
	 * is written here, per type, and `live` stays on the instance's
	 * `signInCode`. See {@link EmailSignUpConfig}.
	 */
	readonly signInCode?: EmailSignUpConfig & { readonly live?: never };
	/**
	 * Signing up by an e-mailed link: `{ signUp }`, per type as `signInCode`.
	 * `enabled` and `live` stay on the instance's `magicLink`.
	 */
	readonly magicLink?: EmailSignUpConfig & {
		readonly live?: never;
		readonly enabled?: never;
	};
	/**
	 * Recorded on every user written, and read by nothing yet. Bump it when the
	 * schema tightens, and the users validated against the old one can be found.
	 * `'1'` when absent.
	 */
	readonly schemaVersion?: string;
}
