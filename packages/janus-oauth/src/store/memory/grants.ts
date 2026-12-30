import { type Id, mintId } from '@softistx/janus';
import { oauthPageLimit, pageAfter } from '../page';
import type {
	OAuthGrantRecord,
	OAuthPage,
	OAuthPageOptions,
	OAuthStore,
} from '../types';
import type { MemoryContext } from './context';
import { copy } from './records';
import { revokeByResource } from './revoke-by-resource';
import { spendDevices } from './spend-devices';

type GrantMethods = Required<
	Pick<
		OAuthStore,
		| 'upsertGrant'
		| 'findGrant'
		| 'findUserGrant'
		| 'listUserGrants'
		| 'revokeGrant'
		| 'revokeUserGrants'
		| 'revokeGrantsByResource'
		| 'deleteUserGrants'
		| 'listClientGrants'
		| 'revokeClientGrants'
		| 'listBoundGrants'
		| 'listGrantsBySid'
	>
>;

/** A grant copied in or out, its `bound` object with it. */
function copyGrant(grant: OAuthGrantRecord): OAuthGrantRecord {
	const { bound, ...rest } = grant;
	return bound === undefined
		? copy(rest)
		: { ...copy(rest), bound: { type: bound.type, id: bound.id } };
}

const byId = (a: OAuthGrantRecord, b: OAuthGrantRecord) =>
	a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** The grant of one user, client and resource. */
const grantOf = (
	{ grants }: MemoryContext,
	userId: Id,
	clientId: string,
	resource: string,
) =>
	[...grants.values()].find(
		(one) =>
			one.userId === userId &&
			one.clientId === clientId &&
			one.resource === resource,
	);

/** Revokes a grant and its tokens, and spends the approved device authorizations under it (but `spare`); `false` when there is no such grant. */
function revoke(state: MemoryContext, id: string, at: Date, spare?: string) {
	const { grants, access, refresh } = state;
	// Spent, and the tokens closed, whether or not the grant exists: a token
	// stored under a grant replaced since is closed here.
	spendDevices(state, (device) => device.grantId === id, spare);
	const grant = grants.get(id);
	if (grant !== undefined && grant.revokedAt === null)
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
	return grant !== undefined;
}

/**
 * Stores a grant, or updates the standing one of the same user, client and
 * resource. A revoked one is never re-opened: it is replaced by a new grant
 * under a new id, so nothing issued under it stands again.
 */
function upsertGrant(state: MemoryContext, grant: OAuthGrantRecord) {
	let held = grantOf(state, grant.userId, grant.clientId, grant.resource);
	let fresh = copyGrant(grant);
	if (held !== undefined && held.revokedAt !== null) {
		const removed = held.id;
		state.grants.delete(removed);
		held = undefined;
		// The removed grant's id is never given back.
		if (fresh.id === removed) fresh = { ...fresh, id: mintId() };
	} else if (held === undefined && state.grants.get(fresh.id) !== undefined) {
		// An offered id naming a grant that is not this key's standing one.
		fresh = { ...fresh, id: mintId() };
	}
	let stored: OAuthGrantRecord = fresh;
	if (held !== undefined) {
		// The bound is set from `grant` as the scopes are: absent removes it.
		// The authorization details likewise: absent removes them.
		const { bound: _bound, authorizationDetails: _details, ...kept } = held;
		stored = {
			...kept,
			scopes: fresh.scopes,
			updatedAt: fresh.updatedAt,
			revokedAt: null,
			...(fresh.bound === undefined ? {} : { bound: fresh.bound }),
			...(fresh.authorizationDetails === undefined
				? {}
				: { authorizationDetails: fresh.authorizationDetails }),
		};
	}
	state.grants.set(stored.id, stored);
	return copyGrant(stored);
}

/** One page of the grants that `match`, in id order. */
function pageOf(
	{ grants }: MemoryContext,
	match: (grant: OAuthGrantRecord) => boolean,
	options: OAuthPageOptions | undefined,
): OAuthPage<OAuthGrantRecord> {
	const limit = oauthPageLimit(options);
	const sorted = [...grants.values()].filter(match).sort(byId);
	const page = pageAfter(sorted, (one) => one.id, limit, options?.cursor);
	return { ...page, items: page.items.map(copyGrant) };
}

/** Closes the tokens a client holds under any grant: one minted under another client's grant (a token exchange) is listed under that grant, so it is found by its own client. */
function closeClientTokens(state: MemoryContext, clientId: string, at: Date) {
	const { access, refresh } = state;
	for (const [hash, token] of access) {
		if (token.clientId === clientId && token.revokedAt === null) {
			access.set(hash, { ...token, revokedAt: new Date(at.getTime()) });
		}
	}
	for (const [hash, token] of refresh) {
		if (token.clientId === clientId && token.revokedAt === null) {
			refresh.set(hash, { ...token, revokedAt: new Date(at.getTime()) });
		}
	}
}

export function grantStore(state: MemoryContext): GrantMethods {
	const { grants, access, refresh, reuses, codes, devices } = state;

	return {
		upsertGrant: async (grant) => upsertGrant(state, grant),
		async findGrant(id) {
			const found = grants.get(id);
			return found === undefined ? null : copyGrant(found);
		},
		async findUserGrant(userId, clientId, resource) {
			const found = grantOf(state, userId, clientId, resource);
			return found === undefined ? null : copyGrant(found);
		},
		async listUserGrants(userId) {
			return [...grants.values()]
				.filter((one) => one.userId === userId)
				.sort(byId)
				.map(copyGrant);
		},
		listBoundGrants: async (bound, options) =>
			pageOf(
				state,
				(one) => one.bound?.type === bound.type && one.bound.id === bound.id,
				options,
			),
		async listGrantsBySid(sid, now) {
			const stands = (token: {
				readonly sid?: string | undefined;
				readonly revokedAt: Date | null;
				readonly expiresAt: Date;
			}) =>
				token.sid === sid &&
				token.revokedAt === null &&
				token.expiresAt.getTime() > now.getTime();
			const found = new Map<string, string>();
			for (const token of state.access.values()) {
				if (stands(token)) found.set(token.grantId, token.clientId);
			}
			for (const token of state.refresh.values()) {
				if (stands(token) && token.rotatedAt === null) {
					found.set(token.grantId, token.clientId);
				}
			}
			return [...found]
				.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
				.map(([grantId, clientId]) => ({ grantId, clientId }));
		},
		async revokeGrant(id, at, options) {
			return revoke(state, id, at, options?.spare);
		},
		async revokeUserGrants(userId, at) {
			let revoked = 0;
			// Every approval of the user, whether or not a grant is standing.
			spendDevices(state, (device) => device.userId === userId);
			for (const grant of [...grants.values()]) {
				if (grant.userId !== userId || grant.revokedAt !== null) continue;
				revoke(state, grant.id, at);
				revoked += 1;
			}
			return revoked;
		},
		listClientGrants: async (clientId, options) =>
			pageOf(state, (one) => one.clientId === clientId, options),
		async revokeClientGrants(clientId, at) {
			let revoked = 0;
			spendDevices(state, (device) => device.clientId === clientId);
			for (const grant of [...grants.values()]) {
				if (grant.clientId !== clientId) continue;
				if (grant.revokedAt === null) revoked += 1;
				// Always: a token stored since the first revoke is closed too.
				revoke(state, grant.id, at);
			}
			closeClientTokens(state, clientId, at);
			return revoked;
		},
		async revokeGrantsByResource(selector, at, options) {
			return revokeByResource(state, selector, at, options?.dryRun === true);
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
				if (token.userId !== userId) continue;
				refresh.delete(hash);
				reuses.delete(hash);
			}
			for (const [hash, code] of codes) {
				if (code.userId === userId) codes.delete(hash);
			}
			for (const [hash, device] of devices) {
				if (device.userId === userId) devices.delete(hash);
			}
			return deleted;
		},
	};
}
