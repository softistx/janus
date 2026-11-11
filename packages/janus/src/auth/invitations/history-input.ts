/** One record of `invitations.importHistory`, checked into an `InvitationRecord` or a refusal that names a shape, never a value. */

import { derivedId, seedOf } from '../../ids/derived';
import { isId } from '../../ids/id';
import type { Context } from '../context';
import type { InvitationRecord } from '../port/types';
import type { HistoryRefusal } from '../types';
import {
	LOCALE_MAX,
	NAME_MAX,
	REF_MAX,
	ROLE_MAX,
	SCOPE_MAX,
	shapedEmail,
	shapedText,
} from './input';

type Settings = NonNullable<Context['config']['invitations']>;

/** The longest `key` the application may give. */
export const KEY_MAX = 100;

/** A record that cannot be imported: why, and on which field when it is `invalid`. */
export interface Refused {
	readonly ok: false;
	readonly key: string | null;
	readonly id: string | null;
	readonly reason: HistoryRefusal;
	readonly field?: string;
}

/** A record ready for the store. */
export interface Checked {
	readonly ok: true;
	readonly key: string;
	readonly record: InvitationRecord;
}

function invalid(key: string | null, field: string): Refused {
	return { ok: false, key, id: null, reason: 'invalid', field };
}

function dateOf(value: unknown): Date | null {
	return value instanceof Date && !Number.isNaN(value.getTime()) ? value : null;
}

/** A `createdAt` the id can carry: a Date of 0 to 2**48 - 1 milliseconds. */
function createdAtOf(value: unknown): Date | null {
	const date = dateOf(value);
	if (date === null) return null;
	const time = date.getTime();
	return Number.isSafeInteger(time) && time >= 0 && time < 2 ** 48
		? date
		: null;
}

/** A janus user id (given as a user or an id), `null` when absent, `undefined` when it is neither. */
function userIdOf(value: unknown): string | null | undefined {
	if (value === undefined || value === null) return null;
	const id: unknown =
		typeof value === 'object' ? (value as { id?: unknown }).id : value;
	return typeof id === 'string' && isId(id) ? id : undefined;
}

/** The optional text `field` holds: `null` when absent, `undefined` when it is not valid. */
function optionalText(value: unknown, max: number): string | null | undefined {
	if (value === undefined || value === null) return null;
	return shapedText(value, max, false) ?? undefined;
}

/** The user type: the only one configured when absent, else a listed name. */
function typeOf(
	settings: Settings,
	key: string,
	value: unknown,
): string | Refused {
	if ((value === undefined || value === null) && settings.types.length === 1) {
		return settings.types[0];
	}
	if (typeof value !== 'string') return invalid(key, 'type');
	if (!settings.types.includes(value)) {
		return { ok: false, key, id: null, reason: 'unknown-type' };
	}
	return value;
}

/** What the status adds to a record: who and when it was answered. */
interface Answer {
	readonly acceptedAt: Date | null;
	readonly acceptedBy: string | null;
	readonly revokedAt: Date | null;
	readonly revokedBy: string | null;
}

function answerOf(
	raw: Record<string, unknown>,
	key: string,
	status: 'accepted' | 'revoked' | 'pending',
): Answer | Refused {
	const none = {
		acceptedAt: null,
		acceptedBy: null,
		revokedAt: null,
		revokedBy: null,
	};
	if (status === 'pending') return none;
	const prefix = status === 'accepted' ? 'accepted' : 'revoked';
	const at = dateOf(raw[`${prefix}At`]);
	if (at === null) return invalid(key, `${prefix}At`);
	const by = userIdOf(raw[`${prefix}By`]);
	if (by === undefined) return invalid(key, `${prefix}By`);
	return status === 'accepted'
		? { ...none, acceptedAt: at, acceptedBy: by }
		: { ...none, revokedAt: at, revokedBy: by };
}

/**
 * Checks `input` — anything an application passed — and builds the record the
 * store keeps: the derived id and unusable code hash, `version: 0`, the
 * dates the record gave and the defaults the rest take.
 */
export function checkHistoryRecord(
	context: Context,
	settings: Settings,
	input: unknown,
): Checked | Refused {
	const raw = (
		typeof input === 'object' && input !== null ? input : {}
	) as Record<string, unknown>;
	const key = shapedText(raw['key'], KEY_MAX, false);
	if (key === null) return invalid(null, 'key');
	const scope = shapedText(raw['scope'], SCOPE_MAX, false);
	if (scope === null) return invalid(key, 'scope');
	const email = shapedEmail(raw['email']);
	if (email === null) return invalid(key, 'email');
	const name = shapedText(raw['name'], NAME_MAX, true);
	if (name === null) return invalid(key, 'name');
	const role = shapedText(raw['role'], ROLE_MAX, false);
	if (role === null) return invalid(key, 'role');
	const locale = optionalText(raw['locale'], LOCALE_MAX);
	if (locale === undefined) return invalid(key, 'locale');
	const ref = optionalText(raw['ref'], REF_MAX);
	if (ref === undefined) return invalid(key, 'ref');
	const invitedBy = userIdOf(raw['invitedBy']);
	if (invitedBy === undefined) return invalid(key, 'invitedBy');
	const type = typeOf(settings, key, raw['type']);
	if (typeof type !== 'string') return type;
	const status = raw['status'];
	if (status !== 'accepted' && status !== 'revoked' && status !== 'pending') {
		return invalid(key, 'status');
	}
	const createdAt = createdAtOf(raw['createdAt']);
	if (createdAt === null) return invalid(key, 'createdAt');
	const expiresAt =
		raw['expiresAt'] === undefined
			? new Date(createdAt.getTime() + settings.lifetimeMs)
			: dateOf(raw['expiresAt']);
	if (expiresAt === null) return invalid(key, 'expiresAt');
	const answer = answerOf(raw, key, status);
	if ('ok' in answer) return answer;

	const id = derivedId(createdAt.getTime(), seedOf('janus-import', scope, key));
	const live = expiresAt.getTime() > context.clock.now().getTime();
	if (status === 'pending' && live) {
		return { ok: false, key, id, reason: 'live-pending' };
	}
	const updatedAt =
		raw['updatedAt'] === undefined
			? (answer.acceptedAt ?? answer.revokedAt ?? createdAt)
			: dateOf(raw['updatedAt']);
	if (updatedAt === null) return invalid(key, 'updatedAt');

	return {
		ok: true,
		key,
		record: {
			id,
			scope,
			email,
			name,
			role,
			locale,
			ref,
			type,
			// Nothing a code hashes to: the prefix is not hex, so no code matches it.
			codeHash: `import:${seedOf(scope, key)}`,
			invitedBy,
			status,
			version: 0,
			createdAt,
			updatedAt,
			expiresAt,
			...answer,
			resentBy: null,
		},
	};
}
