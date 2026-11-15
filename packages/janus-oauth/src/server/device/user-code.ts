/** The user code a person types on another device (RFC 8628 §6.1). */

import { randomInt } from 'node:crypto';
import { hashOAuthSecret } from '../../secrets';

/** Consonants only: no vowel forms a word, no `I`/`O`/`U`/`Y` is mistaken for a digit. 20 letters. */
const ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
const LENGTH = 8;

/** Eight letters, drawn uniformly: `randomInt` rejects the draws that would bias a modulo. */
export function generateUserCode(): string {
	let code = '';
	for (let i = 0; i < LENGTH; i += 1)
		code += ALPHABET[randomInt(ALPHABET.length)];
	return code;
}

/** `BCDFGHJK` as `BCDF-GHJK`, as shown to the user. */
export function displayUserCode(code: string): string {
	return `${code.slice(0, LENGTH / 2)}-${code.slice(LENGTH / 2)}`;
}

/** What a user typed, normalised: uppercased, without `-` or spaces. */
export function normaliseUserCode(input: string): string {
	return input.toUpperCase().replace(/[-\s]/g, '');
}

/** The hash a store keeps for a user code, whatever way it was typed. */
export function hashUserCode(input: string): string {
	return hashOAuthSecret(normaliseUserCode(input));
}
