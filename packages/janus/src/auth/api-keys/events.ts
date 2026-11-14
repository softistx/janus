/** `user.apiKeyCreated` and `user.apiKeyRevoked`: sent from every path that makes or revokes keys. */

import type { Id } from '../../ids/id';
import type { Context } from '../context';
import { emit } from '../events';

/** Who an API key event names: the user's id and type, nothing of the key. */
export interface KeyOwner {
	readonly id: Id;
	readonly type: string;
}

/** `user.apiKeyCreated`, once the key is stored. */
export async function keyCreated(
	context: Context,
	owner: KeyOwner,
	at: Date,
): Promise<void> {
	await emit(context, 'user.apiKeyCreated', owner, at);
}

/**
 * The user a revoke is about, read **before** the write — a failure then
 * leaves nothing written — and only when a listener waits for it. `null`
 * when none does, or when the user is gone (their keys went with them).
 */
export async function ownerForEvent(
	context: Context,
	userId: Id,
): Promise<KeyOwner | null> {
	if (context.events === null) return null;
	const user = await context.store.users.findUser(userId);
	return user === null ? null : { id: user.id, type: user.type };
}

/**
 * `user.apiKeyRevoked`, once, carrying how many keys a revoke ended. Nothing
 * when it ended none — a no-op is no event.
 */
export async function keysRevoked(
	context: Context,
	owner: KeyOwner | null,
	at: Date,
	count: number,
): Promise<void> {
	if (owner === null || count <= 0) return;
	await emit(context, 'user.apiKeyRevoked', owner, at, { count });
}
