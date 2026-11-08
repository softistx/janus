/** The `auth.invitations` surface: issue, resend, revoke, list, preview. */

import {
	InvitationInvalidError,
	InvitationNotPendingError,
	NotFoundError,
	StoreConflict,
} from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { invalidCursor, pageLimit } from '../../pagination/cursor-page';
import type { Context } from '../context';
import type {
	InvitationPatch,
	InvitationRecord,
	InvitationStatus,
	InvitationStore,
} from '../port/types';
import { hashSecret, mintSecret } from '../secrets';
import type { InvitationsApi } from '../types';
import { emitInvitation } from './events';
import { isCode } from './input';
import { issueInvitation } from './issue';
import { toInvitation } from './to-invitation';
import { writeUnderVersion } from './write';

/** `InvitationsApi`, which has no type parameter to degenericise. */
type InternalInvitationsApi = InvitationsApi['invitations'];

const STATUSES: readonly InvitationStatus[] = [
	'pending',
	'accepted',
	'revoked',
];
const ATTEMPTS = 3;

/** The `invitations` of an instance whose `janus()` was given `invitations`. */
export function invitationsApi(
	context: Context,
	invitations: InvitationStore,
): InternalInvitationsApi {
	const settings = context.config.invitations;
	if (settings === null) {
		throw new TypeError('janus: invitationsApi needs janus({ invitations })');
	}
	const { clock } = context;

	/**
	 * Applies a patch to a pending invitation of this scope, under its
	 * version. `NOT_FOUND` for one that is not in this scope, whatever the
	 * reason; `INVITATION_NOT_PENDING` for one that is final. A version that
	 * moved meanwhile is read again, a few times.
	 */
	const changePending = async (
		where: string,
		input: { readonly id: string; readonly scope: string },
		patch: (now: Date) => Omit<InvitationPatch, 'updatedAt'>,
	): Promise<{ readonly record: InvitationRecord; readonly now: Date }> => {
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
			const written = await writeUnderVersion(invitations, found, {
				updatedAt: now,
				...patch(now),
			});
			if (written.moved) continue;
			if (written.record === null) throw missing();
			return { record: written.record, now };
		}
		throw new StoreConflict(
			'version',
			`${where}: the invitation kept changing`,
			{ operation: 'updateInvitation' },
		);
	};

	return {
		async issue(input) {
			return issueInvitation(context, settings, invitations, input);
		},

		async resend(input) {
			const code = mintSecret();
			const { record, now } = await changePending(
				'invitations.resend',
				input,
				(now) => ({
					codeHash: hashSecret(code),
					expiresAt: new Date(now.getTime() + settings.lifetimeMs),
				}),
			);
			await emitInvitation(settings.events, 'invitation.resent', record, now);
			return { invitation: toInvitation(record), code };
		},

		async revoke(input) {
			const { record, now } = await changePending(
				'invitations.revoke',
				input,
				(now) => ({ status: 'revoked', revokedAt: now }),
			);
			await emitInvitation(settings.events, 'invitation.revoked', record, now);
			return toInvitation(record);
		},

		async list(scope, page) {
			const where = 'invitations.list';
			const after = page?.after ?? null;
			if (after !== null && (typeof after !== 'string' || !isId(after))) {
				throw invalidCursor(where, String(after));
			}
			const status = page?.status ?? null;
			if (status !== null && !STATUSES.includes(status)) {
				throw new TypeError(
					`${where}: status must be "pending", "accepted" or "revoked", or absent`,
				);
			}
			const first = pageLimit(page?.limit, where);
			// A scope the application could not have used holds nothing.
			if (typeof scope !== 'string' || scope === '') {
				return { items: [], nextCursor: null };
			}

			const found = await invitations.listScopeInvitations(scope, {
				status,
				first,
				after,
			});
			return {
				items: found.items.map(toInvitation),
				nextCursor: found.nextCursor,
			};
		},

		async preview(code) {
			const invalid = () =>
				new InvitationInvalidError(
					'invitations.preview: this code names no pending invitation',
					{ field: 'code' },
				);
			if (!isCode(code)) throw invalid();

			const record = await invitations.findInvitationByCodeHash(
				hashSecret(code),
			);
			if (
				record === null ||
				record.status !== 'pending' ||
				record.expiresAt.getTime() <= clock.now().getTime()
			) {
				throw invalid();
			}
			return toInvitation(record);
		},
	};
}
