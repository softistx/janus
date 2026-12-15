/**
 * The RFC 8176 authentication methods a session records (`SessionRecord.amr`),
 * and the one place that says which sign-in or step-up proves which.
 *
 * | Proof | `amr` |
 * | --- | --- |
 * | password | `pwd` |
 * | e-mailed code, magic link | `otp` |
 * | passkey (user verified) | `hwk`, `user` |
 * | app code (TOTP) as a second factor or step-up | `otp`, `mfa` |
 * | recovery code as a second factor | `rec`, `mfa` |
 * | passkey as a second factor or step-up | `hwk`, `user`, `mfa` |
 * | social provider | `fed`, plus what its `federatedAmr` grants |
 * | `signInProven` (the application's own proof) | none, or the `amr` it is given |
 *
 * A second factor adds its methods to the first factor's, plus `mfa`.
 */

import { types } from 'node:util';
import type { Session } from '../types/session';

/** The methods each proof records. */
export const AMR = {
	password: ['pwd'],
	oneTimeCode: ['otp'],
	passkey: ['hwk', 'user'],
	appCode: ['otp', 'mfa'],
	recoveryCode: ['rec', 'mfa'],
	passkeySecondFactor: ['hwk', 'user', 'mfa'],
	social: ['fed'],
} as const satisfies Record<string, readonly string[]>;

/** The authentication methods of RFC 8176 a proof may name, beside `fed` and `rec`. */
export const RFC_8176_METHODS = [
	'pwd',
	'otp',
	'hwk',
	'user',
	'mfa',
	'sms',
	'swk',
	'pin',
	'fpt',
	'face',
	'iris',
	'retina',
	'mca',
	'sc',
	'tel',
	'vbm',
	'geo',
	'kba',
	'rba',
	'wia',
] as const;

/** What a proof made elsewhere may record: RFC 8176, plus the `fed` and `rec` janus adds itself. */
const PROVEN_METHODS: ReadonlySet<string> = new Set([
	...RFC_8176_METHODS,
	'fed',
	'rec',
]);

/** The most methods one proof may name. */
const MAX_PROVEN_AMR = 16;

/**
 * The `amr` of a proof the application made elsewhere, checked: a list of at
 * most sixteen distinct RFC 8176 methods (`fed` and `rec` too). Anything
 * else is a bare `TypeError` — the value is the application's own, never a
 * request's, and the message names the shape, not the value.
 */
export function provenAmr(value: unknown, where: string): string[] {
	const refuse = (): never => {
		throw new TypeError(
			`${where}: amr must be a list of at most ${MAX_PROVEN_AMR} distinct RFC 8176 methods (${[...PROVEN_METHODS].join(', ')})`,
		);
	};
	if (!Array.isArray(value)) return refuse();
	// Copied by index first, through no method of the value: an own `some`, a
	// custom iterator or a getter must not make the checks see one list and
	// the session record another.
	const length = value.length;
	if (typeof length !== 'number' || length > MAX_PROVEN_AMR) return refuse();
	const copy: string[] = [];
	for (let index = 0; index < length; index++) {
		const method: unknown = value[index];
		if (typeof method !== 'string' || !PROVEN_METHODS.has(method)) {
			return refuse();
		}
		if (copy.includes(method)) return refuse();
		copy.push(method);
	}
	return copy;
}

/**
 * The own data property `key` of an options object, or `undefined`. A value
 * inherited from a prototype (a polluted `Object.prototype.amr`) is never
 * read, and an accessor is refused: its value could change between checks.
 */
export function ownOption(
	options: object | undefined,
	key: string,
	where: string,
): unknown {
	if (options === undefined || !Object.hasOwn(options, key)) return undefined;
	const descriptor = Object.getOwnPropertyDescriptor(options, key);
	if (descriptor === undefined || !('value' in descriptor)) {
		throw new TypeError(`${where}: options.${key} must be a plain value`);
	}
	return descriptor.value;
}

/**
 * The instant of a proof made elsewhere: a valid `Date`, not after `now`,
 * returned as a copy so that nothing done to the caller's object afterwards
 * (a `setTime`, a `getTime` override) moves it. Anything else is a bare
 * `TypeError`.
 */
export function provenAt(
	value: unknown,
	now: Date,
	where: string,
	name: string,
): Date {
	// `types.isDate` is a brand check that never throws: a Proxy of a Date is
	// refused, a Date from another realm is accepted. The read then needs no
	// `catch`, which the outage scan forbids here.
	const time = types.isDate(value)
		? Date.prototype.getTime.call(value)
		: Number.NaN;
	if (Number.isNaN(time)) {
		throw new TypeError(`${where}: ${name} must be a valid Date`);
	}
	if (time > now.getTime()) {
		throw new TypeError(`${where}: ${name} must not be in the future`);
	}
	return new Date(time);
}

/** `a` then `b`, each value once. */
export function mergeAmr(
	a: readonly string[] | undefined,
	b: readonly string[],
): string[] {
	return [...new Set([...(a ?? []), ...b])];
}

/**
 * Whether a session proved more than one factor: `mfa` was recorded, or a
 * user-verified passkey (`hwk` with `user`) was.
 */
export function isMultiFactor(session: Pick<Session, 'amr'>): boolean {
	const { amr } = session;
	return amr.includes('mfa') || (amr.includes('hwk') && amr.includes('user'));
}
