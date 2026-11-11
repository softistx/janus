/** What `invitations.issue` and its siblings accept from the application, refused as `INVITATION_INVALID` or `NOT_FOUND` when they are not. */

import { InvitationInvalidError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { isStorable } from '../../stores/storable';
import { normalizeEmail } from '../config';
import { refId } from '../context';
import type { UserRef } from '../types';

export const SCOPE_MAX = 512;
export const ROLE_MAX = 100;
export const NAME_MAX = 100;
export const EMAIL_MAX = 254;
export const LOCALE_MAX = 35;
export const REF_MAX = 100;
/** 32 bytes, base64url. */
const CODE = /^[A-Za-z0-9_-]{43}$/;

/** A string of 1 to `max` characters once trimmed that every store can keep, or `null` when it is not one. */
export function shapedText(
	value: unknown,
	max: number,
	trim: boolean,
): string | null {
	const shaped = typeof value === 'string' && (trim ? value.trim() : value);
	if (
		typeof shaped !== 'string' ||
		shaped.length < 1 ||
		shaped.length > max ||
		!isStorable(shaped)
	) {
		return null;
	}
	return shaped;
}

/** The address in the shape of one, normalised the way every e-mail is, or `null`. */
export function shapedEmail(value: unknown): string | null {
	const text = shapedText(value, EMAIL_MAX, true);
	if (text === null) return null;
	const email = normalizeEmail(text);
	const at = email.indexOf('@');
	if (at < 1 || at !== email.lastIndexOf('@') || at === email.length - 1) {
		return null;
	}
	return email;
}

/** {@link shapedText}, thrown as `INVITATION_INVALID` on `field` when it is not one. */
function text(
	where: string,
	field: 'name' | 'role' | 'scope' | 'email' | 'locale' | 'ref',
	value: unknown,
	max: number,
	trim: boolean,
): string {
	const shaped = shapedText(value, max, trim);
	if (shaped === null) {
		throw new InvitationInvalidError(
			`${where}: ${field} must be 1 to ${max} characters`,
			{ field },
		);
	}
	return shaped;
}

/** A scope is the application's own string, kept as given. */
export function scopeOf(where: string, value: unknown): string {
	return text(where, 'scope', value, SCOPE_MAX, false);
}

export function nameOf(where: string, value: unknown): string {
	return text(where, 'name', value, NAME_MAX, true);
}

export function roleOf(where: string, value: unknown): string {
	return text(where, 'role', value, ROLE_MAX, false);
}

export function localeOf(where: string, value: unknown): string | null {
	if (value === undefined || value === null) return null;
	return text(where, 'locale', value, LOCALE_MAX, false);
}

/** The application's opaque reference, kept as given, or `null`. */
export function refOf(where: string, value: unknown): string | null {
	if (value === undefined || value === null) return null;
	return text(where, 'ref', value, REF_MAX, false);
}

/** The address, normalised the way every e-mail is, with the shape of one. */
export function emailOf(where: string, value: unknown): string {
	text(where, 'email', value, EMAIL_MAX, true);
	const email = shapedEmail(value);
	if (email === null) {
		throw new InvitationInvalidError(
			`${where}: email must be an address with one "@"`,
			{ field: 'email' },
		);
	}
	return email;
}

/**
 * The id of the inviter, from a user or an id, or `null` for the system
 * (`invitedBy: null`). `undefined` is not `null`: a forgotten inviter is
 * refused rather than read as a system issue.
 */
export function inviterOf(where: string, value: UserRef | null): string | null {
	if (value === null) return null;
	const id = refId(value);
	if (!isId(id)) {
		throw new InvitationInvalidError(
			`${where}: invitedBy must be a user or a user id`,
			{ field: 'invitedBy' },
		);
	}
	return id;
}

/** Whether `code` has the shape `issue` mints. Anything else names no invitation. */
export function isCode(code: unknown): code is string {
	return typeof code === 'string' && CODE.test(code);
}
