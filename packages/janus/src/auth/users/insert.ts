import { mintId } from '../../ids/id';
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
	} = {},
): Promise<UserRecord> {
	const { store, clock } = context;
	const { password, active, ...rest } = input ?? {};
	const now = clock.now();
	const fields = await validateFields(type, rest, where);
	accept?.(fields);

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
		id: mintId(now.getTime()),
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
	// Once the user exists: an outage opening signUp's session later still
	// leaves a user created, and reported.
	await emit(context, 'user.created', inserted, inserted.createdAt);
	return inserted;
}
