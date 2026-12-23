/** Resolves one user type: its schema, its password policy, its sessions. */

import { parseDuration } from '../../time/duration';
import { fieldName } from './names';
import { normalizer } from './normalize';
import type { PasswordConfig } from './password-config';
import { resolveEmailSignUp } from './resolve-email-sign-up';
import { resolveSocial } from './resolve-social';
import type { ResolvedType } from './resolved-config';
import type { UserTypeConfig } from './user-type';

/** `at` names the type in a refusal; `schemaKey` is the key its schema came in. */
export function resolveType(
	name: string,
	type: UserTypeConfig,
	at: string,
	schemaKey: string,
): ResolvedType {
	if (
		typeof type?.schema !== 'object' ||
		type.schema === null ||
		typeof type.schema['~standard']?.validate !== 'function'
	) {
		throw new TypeError(
			`${at}: ${schemaKey} must be a Standard Schema — a Zod 4, Valibot or ArkType schema`,
		);
	}

	const password =
		type.password === undefined ? null : resolvePassword(type.password, at);

	const renewAfter = type.session?.renewAfter ?? '1d';
	const email = fieldName(type.email ?? 'email', `${at}: email`);

	const phone = resolvePhone(type.phone, at);

	const displayName = fieldName(
		type.displayName ?? 'name',
		`${at}: displayName`,
	);

	const login = { login: password?.login ?? null, email };

	return {
		name,
		schema: type.schema,
		schemaVersion: type.schemaVersion ?? '1',
		password,
		email,
		phone,
		emailSignUp: {
			signInCode: resolveEmailSignUp(type.signInCode, 'signInCode', login, at),
			magicLink: resolveEmailSignUp(type.magicLink, 'magicLink', login, at),
		},
		displayName,
		lifespanMs: parseDuration(
			type.session?.lifespan ?? '7d',
			`${at}: session.lifespan`,
		),
		renewAfterMs:
			renewAfter === false
				? null
				: parseDuration(renewAfter, `${at}: session.renewAfter`),
		absoluteMs:
			type.session?.absolute === undefined
				? null
				: parseDuration(type.session.absolute, `${at}: session.absolute`),
		social: resolveSocial(type.social, login, at),
	};
}

function resolvePhone(
	phone: UserTypeConfig['phone'],
	at: string,
): ResolvedType['phone'] {
	if (phone === undefined) return null;
	const given = typeof phone === 'string' ? { field: phone } : phone;
	if (typeof given !== 'object' || given === null) {
		throw new TypeError(
			`${at}: phone must name the phone field, or be { field, signUp }`,
		);
	}
	const signUp = given.signUp ?? false;
	if (typeof signUp !== 'boolean') {
		throw new TypeError(`${at}: phone.signUp must be a boolean`);
	}
	return { field: fieldName(given.field, `${at}: phone`), signUp };
}

function resolvePassword(
	password: PasswordConfig,
	at: string,
): NonNullable<ResolvedType['password']> {
	const minLength = password.minLength ?? 8;
	if (!Number.isInteger(minLength) || minLength < 1) {
		throw new TypeError(
			`${at}: password.minLength must be an integer of at least 1`,
		);
	}
	const requireVerified = password.requireVerifiedEmail ?? false;
	if (typeof requireVerified !== 'boolean') {
		throw new TypeError(
			`${at}: password.requireVerifiedEmail must be a boolean`,
		);
	}
	return {
		login: fieldName(password.login, `${at}: password.login`),
		normalize: normalizer(
			password.normalize ?? 'lowercaseTrim',
			`${at}: password.normalize`,
		),
		minLength,
		requireVerifiedEmail: requireVerified,
	};
}
