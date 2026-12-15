/**
 * Reads the options of `copyCredentials`, own data properties only: a value
 * inherited from a polluted prototype is never read, an accessor is refused
 * (its value could change between the checks and the writes), and a key
 * nobody listed is refused rather than ignored.
 */

import { ownOption } from '../sessions/amr';
import { CopyCredentialsRefusal } from './refusal';
import type { CopyCredentialsTake } from './types';

const where = 'copyCredentials';

const invalid = (message: string) =>
	new CopyCredentialsRefusal('invalid-options', `${where}: ${message}`);

/** `value` as a plain object whose own keys are all in `allowed`. */
function record(
	value: unknown,
	name: string,
	allowed: readonly string[],
): object {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		throw invalid(`${name} must be an object`);
	}
	for (const key of Reflect.ownKeys(value)) {
		if (typeof key !== 'string' || !allowed.includes(key)) {
			throw invalid(`${name} has a key it does not take: ${String(key)}`);
		}
	}
	return value;
}

/** The own data property `key`, refusing an accessor as a refusal rather than a `TypeError`. */
function own(options: object, key: string, name: string): unknown {
	if (!Object.hasOwn(options, key)) return undefined;
	const descriptor = Object.getOwnPropertyDescriptor(options, key);
	if (descriptor === undefined || !('value' in descriptor)) {
		throw invalid(`${name}.${key} must be a plain value`);
	}
	return ownOption(options, key, where);
}

export interface ParsedSide {
	readonly auth: object;
	readonly userId: string;
}

function side(value: unknown, name: string): ParsedSide {
	const object = record(value, name, ['auth', 'user']);
	const auth = own(object, 'auth', name);
	if (typeof auth !== 'object' || auth === null) {
		throw invalid(`${name}.auth must be what janus() answered`);
	}
	const user = own(object, 'user', name);
	if (typeof user !== 'object' || user === null) {
		throw invalid(`${name}.user must be a user`);
	}
	const id = own(user, 'id', `${name}.user`);
	if (typeof id !== 'string' || id === '') {
		throw invalid(`${name}.user.id must be a non-empty string`);
	}
	return { auth, userId: id };
}

const TAKE_KEYS = [
	'password',
	'secondFactor',
	'passkeys',
	'socialLinks',
] as const;

function take(value: unknown): CopyCredentialsTake {
	const object = record(value, 'take', TAKE_KEYS);
	const read = (key: (typeof TAKE_KEYS)[number]): boolean => {
		const flag = own(object, key, 'take');
		if (typeof flag !== 'boolean') {
			throw invalid(`take.${key} must be true or false, and is required`);
		}
		return flag;
	};
	const parsed = {
		password: read('password'),
		secondFactor: read('secondFactor'),
		passkeys: read('passkeys'),
		socialLinks: read('socialLinks'),
	};
	if (!Object.values(parsed).some(Boolean)) {
		throw invalid('take asks for nothing: set at least one kind to true');
	}
	return parsed;
}

export interface Parsed {
	readonly from: ParsedSide;
	readonly to: ParsedSide;
	readonly take: CopyCredentialsTake;
}

export function parseOptions(options: unknown): Parsed {
	const object = record(options, 'options', ['from', 'to', 'take']);
	return {
		from: side(own(object, 'from', 'options'), 'from'),
		to: side(own(object, 'to', 'options'), 'to'),
		take: take(own(object, 'take', 'options')),
	};
}
