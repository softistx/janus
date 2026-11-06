/** `passkeys.list`, `rename` and `remove`. */

import { isId } from '../../ids/id';
import type { ResolvedType } from '../config';
import { type Context, getRecord, idOf } from '../context';
import { emit } from '../events';
import { assertFresh } from '../sessions/fresh';
import type { Authenticated, Passkey, UserRef } from '../types';
import { checkName } from './name';
import { sessionUserId } from './register';
import { toPasskey } from './view';
import { requirePasskeys } from './wiring';

export async function listPasskeys(
	context: Context,
	type: ResolvedType,
	user: UserRef,
	where: string,
): Promise<readonly Passkey[]> {
	const { store } = requirePasskeys(context, where);
	const record = await getRecord(context, idOf(user), type.name, where);
	const found = await store.listUserPasskeys(record.id);
	return [...found]
		.sort(
			(a, b) =>
				a.createdAt.getTime() - b.createdAt.getTime() ||
				a.credentialId.localeCompare(b.credentialId),
		)
		.map(toPasskey);
}

export async function renamePasskey(
	context: Context,
	type: ResolvedType,
	user: UserRef,
	credentialId: unknown,
	name: unknown,
	where: string,
): Promise<boolean> {
	const { store } = requirePasskeys(context, where);
	const checked = checkName(name, where);
	const record = await getRecord(context, idOf(user), type.name, where);
	if (typeof credentialId !== 'string' || credentialId === '') return false;
	return store.renamePasskey(record.id, credentialId, checked);
}

export async function removePasskey(
	context: Context,
	type: ResolvedType,
	current: Authenticated<{ readonly id: string; readonly type: string }>,
	credentialId: unknown,
	where: string,
): Promise<boolean> {
	const { settings, store } = requirePasskeys(context, where);
	const userId = sessionUserId(current, type, where);
	assertFresh(current, settings.freshWithinMs, context.clock);
	if (
		typeof credentialId !== 'string' ||
		credentialId === '' ||
		!isId(userId)
	) {
		return false;
	}
	const held = await store.findPasskey(credentialId);
	if (!(await store.deletePasskey(userId, credentialId))) return false;
	await emit(
		context,
		'user.passkeyRemoved',
		current.user,
		context.clock.now(),
		{
			// `held` is the user's own: the delete is conditional on the owner.
			passkey: { credentialId, name: held?.name ?? '' },
		},
	);
	return true;
}
