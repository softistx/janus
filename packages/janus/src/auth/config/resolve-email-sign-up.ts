/** `signInCode.signUp` and `magicLink.signUp`, checked at wiring. */

import type { EmailSignUpCheck } from './email-sign-up-config';
import type { MultiTypeConfig } from './janus-config';

type Key = 'signInCode' | 'magicLink';

const KEYS: readonly Key[] = ['signInCode', 'magicLink'];

const everyAddress: EmailSignUpCheck = () => true;

/**
 * The check a type's `signUp` resolves to, or `null`: no sign-up. `block` is
 * the type's `signInCode` or `magicLink`, `login` and `email` its login and
 * e-mail fields (`login` is `null` without a password). A block that is no
 * object is left to the whole-instance refusals, which the one-type form
 * shares it with.
 */
export function resolveEmailSignUp(
	block: unknown,
	key: Key,
	type: { readonly login: string | null; readonly email: string },
	at: string,
): EmailSignUpCheck | null {
	if (typeof block !== 'object' || block === null) return null;
	const signUp = (block as { readonly signUp?: unknown }).signUp;
	if (signUp === undefined || signUp === false) return null;
	if (signUp !== true && typeof signUp !== 'function') {
		throw new TypeError(`${at}: ${key}.signUp must be a boolean or a function`);
	}
	if (type.login !== null && type.login !== type.email) {
		throw new TypeError(
			`${at}: ${key}.signUp needs a type whose login is its e-mail — password.login is "${type.login}", not "${type.email}"`,
		);
	}
	return signUp === true ? everyAddress : (signUp as EmailSignUpCheck);
}

/**
 * With several user types, `signUp` belongs to a type and `live` and `enabled`
 * to the instance: one written in the other's place is refused rather than
 * ignored.
 */
export function refuseMisplacedKeys(
	config: MultiTypeConfig,
	where: string,
): void {
	for (const key of KEYS) {
		const shared = config[key] as { readonly signUp?: unknown } | undefined;
		if (shared?.signUp !== undefined) {
			throw new TypeError(`${where}: ${key}.signUp is set per user type`);
		}
	}
	for (const [name, type] of Object.entries(config.users)) {
		for (const key of KEYS) {
			refuseInstanceKeys(type?.[key], key, `${where}: users.${name}`);
		}
	}
}

/** One type's `signInCode` or `magicLink`: an object holding `signUp` alone. */
function refuseInstanceKeys(block: unknown, key: Key, at: string): void {
	if (block === undefined) return;
	if (typeof block !== 'object' || block === null) {
		throw new TypeError(`${at}: ${key} must be an object — { signUp }`);
	}
	const given = block as {
		readonly live?: unknown;
		readonly enabled?: unknown;
	};
	if (given.live !== undefined) {
		throw new TypeError(`${at}: ${key}.live is set for the whole instance`);
	}
	if (key === 'magicLink' && given.enabled !== undefined) {
		throw new TypeError(`${at}: ${key}.enabled is set for the whole instance`);
	}
}
