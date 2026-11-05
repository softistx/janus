import type { Id } from '@softistx/janus';
import type {
	OAuthAccessTokenRecord,
	OAuthAuthorizationRequestRecord,
	OAuthClientRecord,
	OAuthCodeRecord,
	OAuthGrantRecord,
	OAuthRefreshTokenRecord,
	OAuthStore,
} from './types';

const HASH = /^[0-9a-f]{64}$/;

/** The hash checked: a store of this package never holds a secret, so a plain code or token is a bug at the caller. */
function hashed(value: string, what: string): void {
	if (!HASH.test(value)) {
		throw new TypeError(
			`${what} is not a sha256 hex hash — a store holds hashes, never a code or a token (hashOAuthSecret)`,
		);
	}
}

/** A record copied, so a caller cannot reach the store by mutating what it passed or got back. */
function copy<T extends object>(record: T): T {
	const out: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(record)) {
		out[key] =
			value instanceof Date
				? new Date(value.getTime())
				: Array.isArray(value)
					? [...value]
					: value;
	}
	return out as T;
}

const copyOrNull = <T extends object>(record: T | undefined): T | null =>
	record === undefined ? null : copy(record);

/**
 * The reference store, in memory: what a test uses, and what an adapter
 * author compares against.
 *
 * **Shipped and documented, not a test helper.** It favours being obviously
 * right over being fast, and keeps the rules for real:
 *
 * - each method does all its work before its first `await`, so it is atomic
 *   on one event loop: two spends of one code, or two rotations of one
 *   refresh token, never both win;
 * - every record is copied in and out;
 * - a code or a token is accepted only as a sha256 hex hash, and a plain one
 *   is refused with a `TypeError`.
 *
 * It holds nothing beyond the process.
 */
export function createMemoryOAuthStore(): OAuthStore {
	const clients = new Map<string, OAuthClientRecord>();
	const requests = new Map<string, OAuthAuthorizationRequestRecord>();
	const codes = new Map<string, OAuthCodeRecord>();
	const grants = new Map<string, OAuthGrantRecord>();
	const access = new Map<string, OAuthAccessTokenRecord>();
	const refresh = new Map<string, OAuthRefreshTokenRecord>();

	/** The grant of one user, client and resource. */
	const grantOf = (userId: Id, clientId: string, resource: string) =>
		[...grants.values()].find(
			(one) =>
				one.userId === userId &&
				one.clientId === clientId &&
				one.resource === resource,
		);

	/** Revokes a grant and its tokens; `false` when there is no such grant. */
	const revoke = (id: string, at: Date): boolean => {
		const grant = grants.get(id);
		if (grant === undefined) return false;
		if (grant.revokedAt === null)
			grants.set(id, { ...grant, revokedAt: new Date(at.getTime()) });
		for (const [hash, token] of access) {
			if (token.grantId === id && token.revokedAt === null) {
				access.set(hash, { ...token, revokedAt: new Date(at.getTime()) });
			}
		}
		for (const [hash, token] of refresh) {
			if (token.grantId === id && token.revokedAt === null) {
				refresh.set(hash, { ...token, revokedAt: new Date(at.getTime()) });
			}
		}
		return true;
	};

	return {
		async upsertClient(client) {
			clients.set(client.id, copy(client));
		},
		async findClient(id) {
			return copyOrNull(clients.get(id));
		},
		async deleteClient(id) {
			return clients.delete(id);
		},

		async insertAuthorizationRequest(request) {
			if (!requests.has(request.id)) requests.set(request.id, copy(request));
		},
		async findAuthorizationRequest(id) {
			return copyOrNull(requests.get(id));
		},
		async consumeAuthorizationRequest(id, now) {
			const found = requests.get(id);
			if (found === undefined) return null;
			requests.delete(id);
			return found.expiresAt.getTime() > now.getTime() ? copy(found) : null;
		},

		async insertOAuthCode(code) {
			hashed(code.codeHash, 'codeHash');
			if (!codes.has(code.codeHash)) codes.set(code.codeHash, copy(code));
		},
		async consumeOAuthCode(codeHash, now) {
			const found = codes.get(codeHash);
			if (found === undefined) return { status: 'absent' };
			if (found.consumedAt !== null) {
				return { status: 'replayed', code: copy(found) };
			}
			if (found.expiresAt.getTime() <= now.getTime()) {
				return { status: 'absent' };
			}
			codes.set(codeHash, { ...found, consumedAt: new Date(now.getTime()) });
			return { status: 'consumed', code: copy(found) };
		},

		async upsertGrant(grant) {
			const held = grantOf(grant.userId, grant.clientId, grant.resource);
			const stored: OAuthGrantRecord =
				held === undefined
					? copy(grant)
					: {
							...held,
							scopes: [...grant.scopes],
							updatedAt: new Date(grant.updatedAt.getTime()),
							revokedAt: null,
						};
			grants.set(stored.id, stored);
			return copy(stored);
		},
		async findGrant(id) {
			return copyOrNull(grants.get(id));
		},
		async findUserGrant(userId, clientId, resource) {
			return copyOrNull(grantOf(userId, clientId, resource));
		},
		async listUserGrants(userId) {
			return [...grants.values()]
				.filter((one) => one.userId === userId)
				.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
				.map(copy);
		},
		async revokeGrant(id, at) {
			return revoke(id, at);
		},
		async revokeUserGrants(userId, at) {
			let revoked = 0;
			for (const grant of [...grants.values()]) {
				if (grant.userId !== userId || grant.revokedAt !== null) continue;
				revoke(grant.id, at);
				revoked += 1;
			}
			return revoked;
		},
		async deleteUserGrants(userId) {
			let deleted = 0;
			for (const grant of [...grants.values()]) {
				if (grant.userId === userId && grants.delete(grant.id)) deleted += 1;
			}
			for (const [hash, token] of access) {
				if (token.userId === userId) access.delete(hash);
			}
			for (const [hash, token] of refresh) {
				if (token.userId === userId) refresh.delete(hash);
			}
			for (const [hash, code] of codes) {
				if (code.userId === userId) codes.delete(hash);
			}
			return deleted;
		},

		async insertAccessToken(token) {
			hashed(token.tokenHash, 'tokenHash');
			if (!access.has(token.tokenHash)) {
				access.set(token.tokenHash, copy(token));
			}
		},
		async findAccessToken(tokenHash) {
			return copyOrNull(access.get(tokenHash));
		},
		async revokeAccessToken(tokenHash, at) {
			const found = access.get(tokenHash);
			if (found === undefined) return false;
			if (found.revokedAt === null) {
				access.set(tokenHash, { ...found, revokedAt: new Date(at.getTime()) });
			}
			return true;
		},

		async insertRefreshToken(token) {
			hashed(token.tokenHash, 'tokenHash');
			if (!refresh.has(token.tokenHash)) {
				refresh.set(token.tokenHash, copy(token));
			}
		},
		async findRefreshToken(tokenHash) {
			return copyOrNull(refresh.get(tokenHash));
		},
		async revokeRefreshToken(tokenHash, at) {
			const found = refresh.get(tokenHash);
			if (found === undefined) return false;
			if (found.revokedAt === null) {
				refresh.set(tokenHash, { ...found, revokedAt: new Date(at.getTime()) });
			}
			return true;
		},
		async rotateRefreshToken(currentHash, next, now) {
			hashed(next.accessToken.tokenHash, 'accessToken.tokenHash');
			hashed(next.refreshToken.tokenHash, 'refreshToken.tokenHash');
			const found = refresh.get(currentHash);
			if (found === undefined || found.revokedAt !== null) {
				return { status: 'absent' };
			}
			if (found.rotatedAt !== null) {
				return { status: 'reused', previous: copy(found) };
			}
			if (found.expiresAt.getTime() <= now.getTime()) {
				return { status: 'absent' };
			}
			refresh.set(currentHash, {
				...found,
				rotatedAt: new Date(now.getTime()),
			});
			if (!access.has(next.accessToken.tokenHash)) {
				access.set(next.accessToken.tokenHash, copy(next.accessToken));
			}
			if (!refresh.has(next.refreshToken.tokenHash)) {
				refresh.set(next.refreshToken.tokenHash, copy(next.refreshToken));
			}
			return { status: 'rotated', previous: copy(found) };
		},

		async deleteExpiredOAuthRecords(before) {
			const t = before.getTime();
			let deleted = 0;
			const sweep = <V extends { expiresAt: Date | null }>(
				map: Map<string, V>,
			) => {
				for (const [key, one] of map) {
					if (one.expiresAt !== null && one.expiresAt.getTime() <= t) {
						map.delete(key);
						deleted += 1;
					}
				}
			};
			sweep(clients);
			sweep(requests);
			sweep(codes);
			sweep(access);
			sweep(refresh);
			return deleted;
		},
	};
}
