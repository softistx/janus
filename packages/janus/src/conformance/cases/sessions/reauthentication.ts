import { mintId } from '../../../ids/id';
import { equal, isNull } from '../../assert';
import { at, sessionRecord } from '../../fixtures';
import type { ConformanceCase } from '../../types';

const group = 'sessions';

/** What a step-up moves on a session, and the revoked session it never brings back. */
export const sessionReauthenticationCases: readonly ConformanceCase[] = [
	{
		id: 'sessions.reauthenticate',
		group,
		name: 'moves authenticatedAt on a standing session, and never brings back a revoked one',
		async run({ stores }) {
			const standing = sessionRecord();
			const revoked = sessionRecord({
				revokedAt: at('2126-01-02T00:00:00.000Z'),
			});
			await stores.sessions.insertSession(standing);
			await stores.sessions.insertSession(revoked);
			const now = at('2126-02-01T00:00:00.000Z');

			equal(
				await stores.sessions.reauthenticateSession(standing.id, now),
				{ ...standing, authenticatedAt: now },
				'reauthenticateSession should answer the session with its new authenticatedAt, and every other field as it was',
			);
			equal(
				await stores.sessions.findSessionByTokenHash(standing.tokenHash),
				{ ...standing, authenticatedAt: now },
				'reauthenticateSession should have written authenticatedAt, and read back the same',
			);
			isNull(
				await stores.sessions.reauthenticateSession(revoked.id, now),
				'reauthenticateSession on a revoked session — a confirmation racing a revocation must never bring it back',
			);
			equal(
				await stores.sessions.findSessionByTokenHash(revoked.tokenHash),
				revoked,
				'reauthenticateSession refused on a revoked session should have written nothing',
			);
			isNull(
				await stores.sessions.reauthenticateSession(mintId(), now),
				'reauthenticateSession on an unknown session',
			);
		},
	},
	{
		id: 'sessions.amr',
		group,
		name: 'keeps the methods a session proved, and adds the ones a step-up gives',
		async run({ stores }) {
			const record = sessionRecord({ amr: ['hwk', 'user'] });
			await stores.sessions.insertSession(record);
			equal(
				(await stores.sessions.findSessionByTokenHash(record.tokenHash))?.amr,
				['hwk', 'user'],
				'insertSession should have written amr, and read it back in order',
			);
			const now = at('2126-02-01T00:00:00.000Z');
			equal(
				(await stores.sessions.reauthenticateSession(record.id, now))?.amr,
				['hwk', 'user'],
				'reauthenticateSession without amr should leave amr as it was',
			);
			equal(
				(
					await stores.sessions.reauthenticateSession(record.id, now, [
						'hwk',
						'user',
						'otp',
						'mfa',
					])
				)?.amr,
				['hwk', 'user', 'otp', 'mfa'],
				'reauthenticateSession with amr should add the new methods after the ones the session held',
			);
			equal(
				(await stores.sessions.findSessionByTokenHash(record.tokenHash))?.amr,
				['hwk', 'user', 'otp', 'mfa'],
				'the merged amr should read back the same',
			);

			const legacy = sessionRecord();
			await stores.sessions.insertSession(legacy);
			equal(
				(await stores.sessions.findSessionByTokenHash(legacy.tokenHash))?.amr ??
					[],
				[],
				'a session written without amr reads as none',
			);
		},
	},
	{
		id: 'sessions.reauthenticateMerge',
		group,
		name: 'merges a step-up into the session: authenticatedAt only rises, amr only grows, whatever the order of racing writes',
		async run({ stores }) {
			const early = at('2126-02-01T00:00:00.000Z');
			const late = at('2126-02-01T00:10:00.000Z');
			const record = sessionRecord({
				authenticatedAt: late,
				amr: ['pwd', 'otp'],
			});
			await stores.sessions.insertSession(record);

			equal(
				await stores.sessions.reauthenticateSession(record.id, early, [
					'pwd',
					'hwk',
				]),
				{ ...record, authenticatedAt: late, amr: ['pwd', 'otp', 'hwk'] },
				'reauthenticateSession with an older stamp should keep the later authenticatedAt and add only the missing methods, in order',
			);
			equal(
				(await stores.sessions.reauthenticateSession(record.id, early, []))
					?.amr,
				['pwd', 'otp', 'hwk'],
				'reauthenticateSession with an empty amr should drop nothing',
			);

			for (let round = 0; round < 10; round += 1) {
				const raced = sessionRecord({ authenticatedAt: early });
				await stores.sessions.insertSession(raced);
				await Promise.all([
					stores.sessions.reauthenticateSession(raced.id, late, ['otp', 'mfa']),
					stores.sessions.reauthenticateSession(raced.id, early, ['hwk']),
					stores.sessions.reauthenticateSession(raced.id, late, ['pwd']),
				]);
				const read = await stores.sessions.findSessionByTokenHash(
					raced.tokenHash,
				);
				equal(
					read?.authenticatedAt,
					late,
					'concurrent reauthenticateSession calls: the highest authenticatedAt should win — one atomic merge, never a read then a write',
				);
				equal(
					[...(read?.amr ?? [])].sort(),
					['hwk', 'mfa', 'otp', 'pwd'],
					'concurrent reauthenticateSession calls: every amr value should be kept — one atomic merge, never a read then a write',
				);
			}
		},
	},
	{
		id: 'sessions.reauthenticateRace',
		group,
		name: 'never brings back a session whose revocation races its confirmation',
		async run({ stores }) {
			const now = at('2126-02-01T00:00:00.000Z');
			for (let round = 0; round < 10; round += 1) {
				const record = sessionRecord();
				await stores.sessions.insertSession(record);

				await Promise.all([
					stores.sessions.reauthenticateSession(record.id, now),
					stores.sessions.revokeSession(record.id, now),
				]);

				equal(
					(await stores.sessions.findSessionByTokenHash(record.tokenHash))
						?.revokedAt,
					now,
					'reauthenticateSession racing revokeSession: the session should stay revoked — one conditional write, never a read then a write',
				);
			}
		},
	},
];
