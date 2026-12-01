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

	const nameKey = nameKeyOf(type, fields);
	const inserted = await store.users.insertUser({
		id,
		type: type.name,
		schemaVersion: type.schemaVersion,
		active: active === undefined ? true : active === true,
		fields,
		logins: loginsOf(type, fields, where),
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
	// `insertUser` is idempotent under retry: a user already holding a chosen
	// id that appeared since the read above comes back as the answer, with
	// another creation time. Nothing was written, and it is a conflict.
	if (
		options.id !== undefined &&
		inserted.createdAt.getTime() !== now.getTime()
	) {
		throw idTaken(where, id);
	}
	// Once the user exists: an outage opening signUp's session later still
	// leaves a user created, and reported.
	await emit(context, 'user.created', inserted, inserted.createdAt);
	return inserted;
}

/** `USER_INVALID` for an id that is no UUIDv7, `LOGIN_TAKEN` for one a user holds. */
async function requireFreeId(
	context: Context,
	type: ResolvedType,
	id: string,
	where: string,
): Promise<void> {
	if (typeof id !== 'string' || !isId(id)) {
		throw new UserInvalidError(`${where}: the id is not a UUIDv7`, {
			issues: [{ path: ['id'], message: 'must be a lowercase UUIDv7' }],
			userType: type.name,
		});
	}
	if ((await context.store.users.findUser(id)) !== null) {
		throw idTaken(where, id);
	}
}

/** The refusal of an id a user already holds: the taken-login conflict, naming the id. */
function idTaken(where: string, id: string): StoreConflict {
	return new StoreConflict('login', `${where}: a user already holds this id`, {
		userId: id,
		operation: where,
	});
}
