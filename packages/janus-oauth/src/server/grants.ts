/** What a user allowed: listing it and taking it back. */

import { oauthPageLimit } from '../store/page';
import type {
	OAuthClientRecord,
	OAuthPage,
	OAuthPageOptions,
} from '../store/types';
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

/** One grant of a client, standing or revoked, for an admin screen. */
export interface OAuthClientGrantView extends OAuthGrantView {
	readonly userId: string;
	/** `null` while the grant stands. */
	readonly revokedAt: Date | null;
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
	/**
	 * **Admin side.** One page of the registered clients, in id order. Throws a
	 * `TypeError` when the store has no `listClients` (the capability is
	 * optional on the port).
	 */
	listClients(
		options?: OAuthPageOptions,
	): Promise<OAuthPage<OAuthClientRecord>>;
	/** **Admin side.** One page of one client's grants, standing and revoked, whatever the user, oldest first. */
	listForClient(
		clientId: string,
		options?: OAuthPageOptions,
	): Promise<OAuthPage<OAuthClientGrantView>>;
	/** **Admin side.** Revokes every standing grant of a client and the tokens they opened; answers how many grants. */
	revokeForClient(clientId: string): Promise<number>;
}

function need<
	K extends 'listClients' | 'listClientGrants' | 'revokeClientGrants',
>(ctx: ServerContext, method: K): NonNullable<ServerContext['store'][K]> {
	const found = ctx.store[method];
	if (found === undefined) {
		throw new TypeError(`the store has no ${method}() method`);
	}
	return found.bind(ctx.store) as NonNullable<ServerContext['store'][K]>;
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
		async listClients(options) {
			oauthPageLimit(options);
			return need(ctx, 'listClients')(options);
		},
		async listForClient(clientId, options) {
			oauthPageLimit(options);
			const page = await need(ctx, 'listClientGrants')(clientId, options);
			const name = (await ctx.store.findClient(clientId))?.name ?? null;
			return {
				nextCursor: page.nextCursor,
				items: page.items.map((grant) => ({
					id: grant.id,
					userId: grant.userId,
					clientId: grant.clientId,
					clientName: name,
					resource: grant.resource,
					scopes: [...grant.scopes],
					createdAt: grant.createdAt,
					updatedAt: grant.updatedAt,
					revokedAt: grant.revokedAt,
				})),
			};
		},
		revokeForClient: (clientId) =>
			need(ctx, 'revokeClientGrants')(clientId, ctx.clock.now()),
	};
}
