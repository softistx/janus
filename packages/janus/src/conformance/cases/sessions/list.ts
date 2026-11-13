import { mintId } from '../../../ids/id';
import { equal } from '../../assert';
import { at, sessionRecord } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'sessions';

/** What listing one user's sessions answers: the standing ones, and only that user's. */
export const sessionListCases: readonly ConformanceCase[] = [
	{
		id: 'sessions.listUser',
		group,
		name: 'lists the standing sessions of one user: not revoked, not lapsed at the instant, not another user',
		needs: 'listUserSessions',
		async run({ stores }) {
			const list = stores.sessions.listUserSessions?.bind(stores.sessions);
			if (list === undefined) {
				throw new Error('listUserSessions should be present');
			}
			const userId = mintId();
			const standing = sessionRecord({
				userId,
				device: 'Safari on iOS',
				lastUsedAt: at('2026-01-05T00:00:00.000Z'),
			});
			const plain = sessionRecord({ userId });
			const revoked = sessionRecord({
				userId,
				revokedAt: at('2026-01-02T00:00:00.000Z'),
			});
			const lapsed = sessionRecord({
				userId,
				expiresAt: at('2026-01-10T00:00:00.000Z'),
			});
			const edge = sessionRecord({
				userId,
				expiresAt: at('2026-01-15T00:00:00.000Z'),
			});
			const stranger = sessionRecord();
			for (const record of [standing, plain, revoked, lapsed, edge, stranger]) {
				await stores.sessions.insertSession(record);
			}

			const listed = await list(userId, at('2026-01-15T00:00:00.000Z'));

			equal(
				[...listed].sort((a, b) => a.id.localeCompare(b.id)),
				[standing, plain].sort((a, b) => a.id.localeCompare(b.id)),
				'listUserSessions: only the standing sessions of the user, records verbatim (an expiresAt equal to now has lapsed)',
			);
			equal(
				await list(mintId(), at('2026-01-15T00:00:00.000Z')),
				[],
				'listUserSessions for a user with none answers [], not a failure',
			);
		},
	},
];
