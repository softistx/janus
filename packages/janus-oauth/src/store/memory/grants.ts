import type { Id } from '@softistx/janus';
import { oauthPageLimit, pageAfter } from '../page';
import type { OAuthGrantRecord, OAuthStore } from '../types';
import type { MemoryContext } from './context';
import { copy, copyOrNull } from './records';
import { revokeByResource } from './revoke-by-resource';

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
	>
>;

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

/** Revokes a grant and its tokens; `false` when there is no such grant. */
function revoke(
	{ grants, access, refresh }: MemoryContext,
	id: string,
	at: Date,
) {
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
}

export function grantStore(state: MemoryContext): GrantMethods {
	const { grants, access, refresh, codes } = state;

	return {
		async upsertGrant(grant) {
			const held = grantOf(state, grant.userId, grant.clientId, grant.resource);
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
			return copyOrNull(grantOf(state, userId, clientId, resource));
		},
		async listUserGrants(userId) {
			return [...grants.values()]
				.filter((one) => one.userId === userId)
				.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
				.map(copy);
		},
		async revokeGrant(id, at) {
			return revoke(state, id, at);
		},
		async revokeUserGrants(userId, at) {
			let revoked = 0;
			for (const grant of [...grants.values()]) {
				if (grant.userId !== userId || grant.revokedAt !== null) continue;
				revoke(state, grant.id, at);
				revoked += 1;
			}
			return revoked;
		},
		async listClientGrants(clientId, options) {
			const limit = oauthPageLimit(options);
			const sorted = [...grants.values()]
				.filter((one) => one.clientId === clientId)
				.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
			const page = pageAfter(sorted, (one) => one.id, limit, options?.cursor);
			return { ...page, items: page.items.map(copy) };
		},
		async revokeClientGrants(clientId, at) {
			let revoked = 0;
			for (const grant of [...grants.values()]) {
				if (grant.clientId !== clientId) continue;
				if (grant.revokedAt === null) revoked += 1;
				// Always: a token stored since the first revoke is closed too.
				revoke(state, grant.id, at);
			}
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
				if (token.userId === userId) refresh.delete(hash);
			}
			for (const [hash, code] of codes) {
				if (code.userId === userId) codes.delete(hash);
			}
			return deleted;
		},
	};
}
