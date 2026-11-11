/** What the history import's specs share: a record of each status, as the old system would have kept it. Specs only. */

import { mintId } from '../../ids/id';
import { DAY } from './invitations.fixtures';

/** The `fixedClock` of `setup()`: 2026-11-08. */
export const NOW = Date.UTC(2026, 10, 8);
export const WHEN = new Date(NOW - 60 * DAY);

const base = {
	scope: 'org-1',
	name: 'Grace',
	role: 'member',
	createdAt: WHEN,
};

export function accepted(key: string, extra: Record<string, unknown> = {}) {
	return {
		...base,
		key,
		email: `${key}@example.com`,
		status: 'accepted',
		acceptedAt: new Date(WHEN.getTime() + DAY),
		acceptedBy: mintId(),
		...extra,
	};
}

export function revoked(key: string, extra: Record<string, unknown> = {}) {
	return {
		...base,
		key,
		email: `${key}@example.com`,
		status: 'revoked',
		revokedAt: new Date(WHEN.getTime() + DAY),
		...extra,
	};
}

/** A pending record that lapsed 30 days before `NOW` (created 60 days ago, seven-day lifetime). */
export function lapsed(key: string, extra: Record<string, unknown> = {}) {
	return {
		...base,
		key,
		email: `${key}@example.com`,
		status: 'pending',
		...extra,
	};
}
