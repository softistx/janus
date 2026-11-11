/** `invitations.get`, `list`, `count` and `preview`: reads that write nothing. */

import { createHash } from 'node:crypto';
import { CursorFilterMismatchError } from '../../errors/janus-error';
import { isId } from '../../ids/id';
import {
	invalidCursor,
	MAX_PAGE_SIZE,
	pageLimit,
} from '../../pagination/cursor-page';
import type { Clock } from '../../time/clock';
import type { Context } from '../context';
import type {
	InvitationFilter,
	InvitationStatus,
	InvitationStore,
} from '../port/types';
import type { InvitationsApi } from '../types';
import type { InvitedType } from './invited-type';
import { previewInvitation } from './preview';
import { toInvitation } from './to-invitation';

type Api = InvitationsApi['invitations'];

const STATUSES: readonly InvitationStatus[] = [
	'pending',
	'accepted',
	'revoked',
];

/** The filters of `list` and `count`, validated: a wrong one is a `TypeError`, never an unfiltered answer. */
function filterOf(
	where: string,
	input:
		| { status?: unknown; role?: unknown; ref?: unknown; lapsed?: unknown }
		| undefined,
	now: Date,
): InvitationFilter {
	const status = input?.status ?? null;
	if (status !== null && !STATUSES.includes(status as InvitationStatus)) {
		throw new TypeError(
			`${where}: status must be "pending", "accepted" or "revoked", or absent`,
		);
	}
	const role = input?.role ?? null;
	if (role !== null && (typeof role !== 'string' || role === '')) {
		throw new TypeError(`${where}: role must be a non-empty string, or absent`);
	}
	const ref = input?.ref ?? null;
	if (ref !== null && (typeof ref !== 'string' || ref === '')) {
		throw new TypeError(`${where}: ref must be a non-empty string, or absent`);
	}
	const mode = input?.lapsed ?? null;
	if (mode !== null && mode !== 'exclude' && mode !== 'only') {
		throw new TypeError(
			`${where}: lapsed must be "exclude" or "only", or absent`,
		);
	}
	return {
		status: status as InvitationStatus | null,
		role: role as string | null,
		ref: ref as string | null,
		lapsed: mode === null ? null : { mode, now },
	};
}

/**
 * The cursor a list hands out: the store's own last id, behind a fingerprint
 * of the list it came from (scope, status, role, ref, lapsed, order). The store never
 * sees the fingerprint, so every store gets the binding.
 */
function fingerprint(
	scope: string,
	filter: InvitationFilter,
	order: 'asc' | 'desc',
): string {
	const key = JSON.stringify([
		scope,
		filter.status,
		filter.role,
		filter.ref,
		filter.lapsed?.mode ?? null,
		order,
	]);
	return createHash('sha256').update(key).digest('hex').slice(0, 16);
}

/** The store's id out of a cursor issued for `print`; refused when it was issued for another list. */
function openCursor(where: string, cursor: unknown, print: string): string {
	if (typeof cursor !== 'string') throw invalidCursor(where, String(cursor));
	const [issuedFor, id, ...rest] = cursor.split('.');
	if (
		rest.length > 0 ||
		issuedFor === undefined ||
		id === undefined ||
		!/^[0-9a-f]{16}$/.test(issuedFor) ||
		!isId(id)
	) {
		throw invalidCursor(where, cursor);
	}
	if (issuedFor !== print) {
		throw new CursorFilterMismatchError(
			`${where}: this cursor was issued for another scope, status, role, ref, lapsed or order than the one given`,
		);
	}
	return id;
}

/** Counts by paging, for a store without `countScopeInvitations`. */
async function countByPaging(
	invitations: InvitationStore,
	scope: string,
	filter: InvitationFilter,
): Promise<number> {
	let total = 0;
	let after: string | null = null;
	do {
		const found: Awaited<ReturnType<InvitationStore['listScopeInvitations']>> =
			await invitations.listScopeInvitations(scope, {
				...filter,
				first: MAX_PAGE_SIZE,
				after,
			});
		total += found.items.length;
		after = found.nextCursor;
	} while (after !== null);
	return total;
}

export function readApi(
	invitations: InvitationStore,
	clock: Clock,
	settings: NonNullable<Context['config']['invitations']>,
	invited: InvitedType,
): Pick<Api, 'get' | 'list' | 'count' | 'preview'> {
	return {
		async count(scope, filter) {
			const checked = filterOf('invitations.count', filter, clock.now());
			if (typeof scope !== 'string' || scope === '') return 0;
			return invitations.countScopeInvitations === undefined
				? countByPaging(invitations, scope, checked)
				: invitations.countScopeInvitations(scope, checked);
		},

		async get(input) {
			const id: unknown = input?.id;
			const scope: unknown = input?.scope;
			if (typeof id !== 'string' || !isId(id)) return null;
			if (typeof scope !== 'string' || scope === '') return null;
			const found = await invitations.findInvitation(id);
			// An id of another scope is no invitation at all.
			return found === null || found.scope !== scope
				? null
				: toInvitation(found, settings.types[0]);
		},

		async list(scope, page) {
			const where = 'invitations.list';
			const order = page?.order ?? 'asc';
			if (order !== 'asc' && order !== 'desc') {
				throw new TypeError(
					`${where}: order must be "asc" or "desc", or absent`,
				);
			}
			const rawAfter = page?.after ?? null;
			const filter = filterOf(where, page, clock.now());
			const first = pageLimit(page?.limit, where);
			// A scope the application could not have used holds nothing.
			if (typeof scope !== 'string' || scope === '') {
				return { items: [], nextCursor: null };
			}
			const print = fingerprint(scope, filter, order);
			const after =
				rawAfter === null ? null : openCursor(where, rawAfter, print);

			const found = await invitations.listScopeInvitations(scope, {
				...filter,
				first,
				after,
				order,
			});
			return {
				items: found.items.map((record) =>
					toInvitation(record, settings.types[0]),
				),
				nextCursor:
					found.nextCursor === null ? null : `${print}.${found.nextCursor}`,
			};
		},

		async preview(code) {
			return previewInvitation(invitations, clock, settings, invited, code);
		},
	};
}
