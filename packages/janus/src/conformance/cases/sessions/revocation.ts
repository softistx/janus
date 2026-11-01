import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { at, sessionRecord } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'sessions';

/** What a revocation marks — one session, or every one of a user — and what it keeps. */
export const sessionRevocationCases: readonly ConformanceCase[] = [
	{
		id: 'sessions.revoke',
		group,
		name: 'revokes once and keeps the first revokedAt; answers false only when there is no session',
		async run({ stores }) {
			const record = sessionRecord();
			await stores.sessions.insertSession(record);
			const first = at('2026-02-01T00:00:00.000Z');

			equal(
				await stores.sessions.revokeSession(record.id, first),
				true,
				'revokeSession on a standing session',
			);
			equal(
				await stores.sessions.revokeSession(
					record.id,
					at('2026-03-01T00:00:00.000Z'),
				),
				true,
				'revokeSession on a revoked session still answers true: the session exists',
			);
			equal(
				(await stores.sessions.findSessionByTokenHash(record.tokenHash))
					?.revokedAt,
				first,
				'revokeSession twice should keep the first revokedAt',
			);
			equal(
				await stores.sessions.revokeSession(mintId(), first),
				false,
				'revokeSession on an unknown session',
			);
		},
	},
	{
		id: 'sessions.revokeUser',
		group,
		name: 'revokes every standing session of one user but the one excepted, and counts only what it revoked',
		async run({ stores }) {
			const userId = mintId();
			const current = sessionRecord({ userId });
			const other = sessionRecord({ userId });
			const already = sessionRecord({
				userId,
				revokedAt: at('2026-01-02T00:00:00.000Z'),
			});
			const stranger = sessionRecord();
			for (const record of [current, other, already, stranger]) {
				await stores.sessions.insertSession(record);
			}
			const now = at('2026-02-01T00:00:00.000Z');

			equal(
				await stores.sessions.revokeUserSessions(userId, now, current.id),
				1,
				'revokeUserSessions with except: how many this call revoked',
			);
			isNull(
				(await stores.sessions.findSessionByTokenHash(current.tokenHash))
					?.revokedAt ?? null,
				'revokeUserSessions should spare the excepted session',
			);
			equal(
				(await stores.sessions.findSessionByTokenHash(already.tokenHash))
					?.revokedAt,
				already.revokedAt,
				'revokeUserSessions should keep an earlier revokedAt',
			);
			equal(
				await stores.sessions.findSessionByTokenHash(stranger.tokenHash),
				stranger,
				'revokeUserSessions should not touch another user',
			);
			equal(
				await stores.sessions.revokeUserSessions(userId, now),
				1,
				'revokeUserSessions without except',
			);
			equal(
				await stores.sessions.revokeUserSessions(mintId(), now),
				0,
				'revokeUserSessions for a user with none answers 0, not a failure',
			);
		},
	},
	{
		id: 'sessions.revokeUserIssuedBefore',
		group,
		name: 'revokes only the sessions created strictly before issuedBefore, and still spares the one excepted',
		async run({ stores }) {
			const userId = mintId();
			const cutoff = at('2026-01-10T00:00:00.000Z');
			const older = sessionRecord({
				userId,
				createdAt: at('2026-01-09T23:59:59.999Z'),
			});
			const olderSpared = sessionRecord({
				userId,
				createdAt: at('2026-01-05T00:00:00.000Z'),
			});
			const atCutoff = sessionRecord({ userId, createdAt: cutoff });
			const newer = sessionRecord({
				userId,
				createdAt: at('2026-01-11T00:00:00.000Z'),
			});
			for (const record of [older, olderSpared, atCutoff, newer]) {
				await stores.sessions.insertSession(record);
			}
			const now = at('2026-02-01T00:00:00.000Z');

			equal(
				await stores.sessions.revokeUserSessions(
					userId,
					now,
					olderSpared.id,
					cutoff,
				),
				1,
				'revokeUserSessions with issuedBefore and except: how many this call revoked',
			);
			const revokedAt = async (record: typeof older) =>
				(await stores.sessions.findSessionByTokenHash(record.tokenHash))
					?.revokedAt ?? null;
			equal(
				await revokedAt(older),
				now,
				'a session created before the cut-off goes',
			);
			isNull(await revokedAt(olderSpared), 'the excepted session stands');
			isNull(
				await revokedAt(atCutoff),
				'a session created at the cut-off stands',
			);
			isNull(
				await revokedAt(newer),
				'a session created after the cut-off stands',
			);

			// Without an except, the older session that was spared goes too.
			equal(
				await stores.sessions.revokeUserSessions(
					userId,
					now,
					undefined,
					cutoff,
				),
				1,
				'revokeUserSessions with issuedBefore and no except: only the older session left',
			);
			equal(
				await revokedAt(olderSpared),
				now,
				'without an except, the older session goes as well',
			);
			isNull(await revokedAt(atCutoff), 'still standing at the cut-off');
		},
	},
];
