/** `invitations.list` and `invitations.preview`: reads that write nothing. */

import { InvitationInvalidError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import { invalidCursor, pageLimit } from '../../pagination/cursor-page';
import type { Clock } from '../../time/clock';
import type { InvitationStatus, InvitationStore } from '../port/types';
import { hashSecret } from '../secrets';
import type { InvitationsApi } from '../types';
import type { AnyTypeApi } from '../users/any-type-api';
import { isCode } from './input';
import { toInvitation, toPreview } from './to-invitation';

type Api = InvitationsApi['invitations'];

const STATUSES: readonly InvitationStatus[] = [
	'pending',
	'accepted',
	'revoked',
];

export function readApi(
	invitations: InvitationStore,
	clock: Clock,
	invited: () => AnyTypeApi,
): Pick<Api, 'list' | 'preview'> {
	return {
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
			const user = await invited().findByEmail(record.email);
			const signsIn = user?.emailVerified === true && user.hasPassword;
			return toPreview(record, !signsIn);
		},
	};
}
