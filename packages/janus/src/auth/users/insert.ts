import { StoreConflict, UserInvalidError } from '../../errors/janus-error';
import { isId, mintId } from '../../ids/id';
import type { ResolvedType } from '../config';
import {
	type Context,
	checkPassword,
	loginsOf,
	nameKeyOf,
	requireHasher,
	validateFields,
} from '../context';
import { emit } from '../events';
import type { JsonObject, UserRecord } from '../port/types';
import type { Input } from './flow-types';

/**
 * Validates, hashes, writes once. What `create`, `signUp` and `findOrCreate`
 * share. `accept` sees the validated fields and may throw to refuse before
 * anything is written; it is `findOrCreate`'s check that the input names the
 * key it was asked for. `emailVerified` writes the user with their e-mail
 * proved — the provider of a social sign-up vouched for it — and
 * `phoneVerified` with their phone proved, by the code that signs them up.
 * `id` is the id a caller chose (an import keeping the ids it already has):
 * a UUIDv7 no user holds, or the write is refused before anything is stored.
 */
export async function insert(
	context: Context,
	type: ResolvedType,
	input: Input,
	where: string,
	accept?: (fields: JsonObject) => void,
	options: {
		readonly emailVerified?: boolean;
		readonly phoneVerified?: boolean;
		readonly id?: string;
	} = {},
): Promise<UserRecord> {
	const { store, clock } = context;
	const { password, active, ...rest } = input ?? {};
	const now = clock.now();
	// A chosen id is checked first: a malformed one costs nothing to refuse.
	if (options.id !== undefined) requireIdShape(type, options.id, where);
	const fields = await validateFields(type, rest, where);
	accept?.(fields);
	const id = options.id ?? mintId(now.getTime());
	if (options.id !== undefined) await requireFreeId(context, type, id, where);

	let hash: UserRecord['password'] = null;
	if (password !== undefined) {
		checkPassword(type, password as string, where);
		hash = {
			hash: await requireHasher(context, where).hash(password as string),
			updatedAt: now,
		};
	}

	const logins = loginsOf(type, fields, where);
	const nameKey = nameKeyOf(type, fields);
	const inserted = await store.users.insertUser({
		id,
		type: type.name,
		schemaVersion: type.schemaVersion,
		active: active === undefined ? true : active === true,
		fields,
		logins,
		password: hash,
		secondFactor: null,
		avatar: null,
		emailVerifiedAt: options.emailVerified === true ? now : null,
		...(options.phoneVerified === true ? { phoneVerifiedAt: now } : {}),
		...(nameKey === null ? {} : { nameKey }),
		version: 0,
		createdAt: now,
		updatedAt: now,
	});
	// `insertUser` is idempotent under retry: a user that took this id since
	// the read above comes back as the answer, written by someone else.
	// Nothing was written here, and it is a conflict. Only what this write
	// owns can tell the two apart: its creation time, its logins, its fields.
	if (
		options.id !== undefined &&
		!isOwnWrite(inserted, { logins, fields, hash, now })
	) {
		throw idTaken(where, id, type.name);
	}
	// Once the user exists: an outage opening signUp's session later still
	// leaves a user created, and reported.
	await emit(context, 'user.created', inserted, inserted.createdAt);
	return inserted;
}

/** `USER_INVALID` for an id that is no UUIDv7 (a JavaScript caller may pass any value). */
function requireIdShape(type: ResolvedType, id: string, where: string): void {
	if (typeof id === 'string' && isId(id)) return;
	throw new UserInvalidError(`${where}: the id is not a UUIDv7`, {
		issues: [{ path: ['id'], message: 'must be a lowercase UUIDv7' }],
		userType: type.name,
	});
}

/**
 * `LOGIN_TAKEN` for an id a user holds. The id is the primary key, so a read
 * first is enough to refuse early; `insert` checks the answer too, for the race.
 */
async function requireFreeId(
	context: Context,
	type: ResolvedType,
	id: string,
	where: string,
): Promise<void> {
	if ((await context.store.users.findUser(id)) !== null) {
		throw idTaken(where, id, type.name);
	}
}

/** Whether the store answered the record this write sent, not another user's. */
function isOwnWrite(
	stored: UserRecord,
	sent: {
		readonly logins: readonly string[];
		readonly fields: JsonObject;
		readonly hash: UserRecord['password'];
		readonly now: Date;
	},
): boolean {
	return (
		stored.createdAt.getTime() === sent.now.getTime() &&
		canonical(stored.logins) === canonical(sent.logins) &&
		canonical(stored.fields) === canonical(sent.fields) &&
		(sent.hash === null || stored.password?.hash === sent.hash.hash)
	);
}

/** JSON with every object's keys sorted: a store that reorders keys (jsonb) still compares equal. */
function canonical(value: unknown): string {
	return JSON.stringify(value, (_key, v: unknown) =>
		v !== null && typeof v === 'object' && !Array.isArray(v)
			? Object.fromEntries(
					Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
				)
			: v,
	);
}

/** The refusal of an id a user already holds: the taken-login conflict, naming the id. */
function idTaken(where: string, id: string, userType: string): StoreConflict {
	return new StoreConflict('login', `${where}: a user already holds this id`, {
		userId: id,
		userType,
		operation: where,
	});
}
