/** What a user allowed: listing it and taking it back. */

import type { ServerContext } from './options';

/** A user, as far as the grants need: an `@softistx/janus` user fits. */
export interface OAuthGrantOwner {
	readonly id: string;
}

/** One standing grant, for a "connected applications" screen. */
export interface OAuthGrantView {
	readonly id: string;
	readonly clientId: string;
	/** The client's name, or `null` when the client was deleted since. */
	readonly clientName: string | null;
	readonly resource: string;
	readonly scopes: readonly string[];
	readonly createdAt: Date;
	/** When the scopes were last set by a consent. */
	readonly updatedAt: Date;
}

/** The user's side of grants: what they allowed, and taking it back. */
export interface OAuthGrants {
	/** The user's standing grants (not the revoked), oldest first. */
	list(user: OAuthGrantOwner): Promise<readonly OAuthGrantView[]>;
	/**
	 * Revokes one of the user's own grants and every token it opened.
	 * `true` when the grant is the user's (also when already revoked), `false`
	 * when it does not exist or belongs to someone else: the two look alike,
	 * so a caller cannot probe other users' grant ids.
	 */
	revoke(user: OAuthGrantOwner, grantId: string): Promise<boolean>;
	/** Revokes all the user's standing grants and their tokens; answers how many. */
	revokeAll(user: OAuthGrantOwner): Promise<number>;
}

export function createGrants(ctx: ServerContext): OAuthGrants {
	return {
		async list(user) {
			const grants = await ctx.store.listUserGrants(user.id);
			const standing = grants.filter((grant) => grant.revokedAt === null);
			const names = new Map<string, string | null>();
			for (const clientId of new Set(standing.map((g) => g.clientId))) {
				names.set(
					clientId,
					(await ctx.store.findClient(clientId))?.name ?? null,
				);
			}
			return standing.map((grant) => ({
				id: grant.id,
				clientId: grant.clientId,
				clientName: names.get(grant.clientId) ?? null,
				resource: grant.resource,
				scopes: [...grant.scopes],
				createdAt: grant.createdAt,
				updatedAt: grant.updatedAt,
			}));
		},
		async revoke(user, grantId) {
			const grant = await ctx.store.findGrant(grantId);
			if (grant === null || grant.userId !== user.id) return false;
			await ctx.store.revokeGrant(grantId, ctx.clock.now());
			return true;
		},
		revokeAll: (user) => ctx.store.revokeUserGrants(user.id, ctx.clock.now()),
	};
}
