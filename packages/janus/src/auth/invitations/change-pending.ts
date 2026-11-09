/** Applies a patch to a pending invitation of one scope, under its version. */

import {
	InvitationNotPendingError,
	NotFoundError,
	StoreConflict,
} from '../../errors/janus-error';
import { isId } from '../../ids/id';
import type { Clock } from '../../time/clock';
import type {
	InvitationPatch,
	InvitationRecord,
	InvitationStore,
} from '../port/types';
import { writeUnderVersion } from './write';

const ATTEMPTS = 3;

/**
 * `NOT_FOUND` for an invitation that is not in this scope, whatever the
 * reason; `INVITATION_NOT_PENDING` for one that is final. `before` runs on the
 * pending record just before its write, and may refuse it. A version that
 * moved meanwhile is read again, a few times.
 */
export async function changePending(
	invitations: InvitationStore,
	clock: Clock,
	where: string,
	input: { readonly id: string; readonly scope: string },
	patch: (now: Date) => Omit<InvitationPatch, 'updatedAt'>,
	before?: (found: InvitationRecord, now: Date) => Promise<void>,
): Promise<{ readonly record: InvitationRecord; readonly now: Date }> {
	const missing = () => new NotFoundError(`${where}: no such invitation`);
	const id: unknown = input?.id;
	const scope: unknown = input?.scope;
	if (typeof id !== 'string' || !isId(id) || typeof scope !== 'string') {
		throw missing();
	}

	for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
		const found = await invitations.findInvitation(id);
		// An id of another scope is no invitation at all: a request-supplied
		// id must not tell which invitations exist elsewhere.
		if (found === null || found.scope !== scope) throw missing();
		if (found.status !== 'pending') {
			throw new InvitationNotPendingError(
				`${where}: the invitation is ${found.status}`,
			);
		}

		const now = clock.now();
		await before?.(found, now);
		const written = await writeUnderVersion(invitations, found, {
			updatedAt: now,
			...patch(now),
		});
		if (written.moved) continue;
		if (written.record === null) throw missing();
		return { record: written.record, now };
	}
	throw new StoreConflict('version', `${where}: the invitation kept changing`, {
		operation: 'updateInvitation',
	});
}
