import type { SessionStore } from '@softistx/janus';
import { count, stamp, stampOrEmpty, toSession, toSessions } from './replies';
import { type Evaluate, ignore, runner } from './runner';
import {
	DELETE_USER_SESSIONS,
	EXTEND_SESSION,
	FIND_SESSION,
	INSERT_SESSION,
	LIST_USER_SESSIONS,
	REAUTHENTICATE_SESSION,
	REVOKE_SESSION,
	REVOKE_USER_SESSIONS,
} from './scripts';

export function sessionStore(evaluate: Evaluate, prefix: string): SessionStore {
	const run = runner(evaluate, 'sessions', prefix);

	return {
		insertSession: (record) =>
			run(
				'insertSession',
				INSERT_SESSION,
				[
					record.id,
					record.tokenHash,
					record.userId,
					stamp(record.authenticatedAt),
					stamp(record.expiresAt),
					stampOrEmpty(record.revokedAt),
					stamp(record.createdAt),
					record.device ?? '',
					record.lastUsedAt === undefined ? '' : stamp(record.lastUsedAt),
					(record.amr ?? []).join(' '),
				],
				ignore,
			),

		findSessionByTokenHash: (tokenHash) =>
			run('findSessionByTokenHash', FIND_SESSION, [tokenHash], toSession),

		extendSession: (id, expiresAt, lastUsedAt) =>
			run(
				'extendSession',
				EXTEND_SESSION,
				[
					id,
					stamp(expiresAt),
					lastUsedAt === undefined ? '' : stamp(lastUsedAt),
				],
				toSession,
			),

		reauthenticateSession: (id, at, amr) =>
			run(
				'reauthenticateSession',
				REAUTHENTICATE_SESSION,
				[id, stamp(at), amr === undefined ? '0' : '1', (amr ?? []).join(' ')],
				toSession,
			),

		revokeSession: (id, at) =>
			run(
				'revokeSession',
				REVOKE_SESSION,
				[id, stamp(at)],
				(reply, call) => count(reply, call) === 1,
			),

		listUserSessions: (userId, now) =>
			run(
				'listUserSessions',
				LIST_USER_SESSIONS,
				[userId, stamp(now)],
				toSessions,
			),

		revokeUserSessions: (userId, at, except, issuedBefore) =>
			run(
				'revokeUserSessions',
				REVOKE_USER_SESSIONS,
				[
					userId,
					stamp(at),
					except ?? '',
					issuedBefore === undefined ? '' : stamp(issuedBefore),
				],
				count,
			),

		deleteUserSessions: (userId) =>
			run('deleteUserSessions', DELETE_USER_SESSIONS, [userId], count),
	};
}
