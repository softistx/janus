/** The `sessionRevocation` capability: a tombstone first, then the sweep. */

import type {
	OAuthSessionRevocation,
	OAuthSessionRevocationCounts,
} from '../types';
import type { MemoryContext } from './context';

/** Keeps the later of the tombstone's two ends. */
function bury(
	sessions: MemoryContext['endedSessions'],
	sid: string,
	until: Date,
): void {
	const held = sessions.get(sid);
	if (held === undefined || held.expiresAt.getTime() < until.getTime()) {
		sessions.set(sid, { expiresAt: new Date(until.getTime()) });
	}
}

/** Replaces every record `end` answers a successor for, and counts them. */
function endWhere<V>(
	map: Map<string, V>,
	end: (record: V) => V | null,
): number {
	let ended = 0;
	for (const [key, record] of map) {
		const next = end(record);
		if (next === null) continue;
		map.set(key, next);
		ended += 1;
	}
	return ended;
}

function deleteCodes(codes: MemoryContext['codes'], sid: string): number {
	let deleted = 0;
	for (const [key, code] of codes) {
		if (code.sid !== sid || code.consumedAt !== null) continue;
		codes.delete(key);
		deleted += 1;
	}
	return deleted;
}

function sweep(
	state: MemoryContext,
	sid: string,
	at: Date,
): OAuthSessionRevocationCounts {
	const revoke = <V extends { sid?: string; revokedAt: Date | null }>(
		record: V,
	): V | null =>
		record.sid === sid && record.revokedAt === null
			? { ...record, revokedAt: new Date(at.getTime()) }
			: null;
	return {
		codes: deleteCodes(state.codes, sid),
		deviceAuthorizations: endWhere(state.devices, (device) =>
			device.sid === sid &&
			device.status === 'approved' &&
			device.consumedAt === null
				? { ...device, status: 'denied' as const }
				: null,
		),
		accessTokens: endWhere(state.access, revoke),
		refreshTokens: endWhere(state.refresh, revoke),
	};
}

export function sessionRevocationStore(
	state: MemoryContext,
): Required<OAuthSessionRevocation> {
	return {
		async revokeSession(sid, { at, until }) {
			bury(state.endedSessions, sid, until);
			return sweep(state, sid, at);
		},
		async isSessionRevoked(sid, now) {
			const held = state.endedSessions.get(sid);
			return held !== undefined && held.expiresAt.getTime() > now.getTime();
		},
	};
}
