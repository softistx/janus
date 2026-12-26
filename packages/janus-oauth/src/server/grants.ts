/** What a user allowed: listing it and taking it back. */

import { oauthClientCountSource } from '../store/count';
import { oauthPageLimit } from '../store/page';
import type {
	OAuthBound,
	OAuthClientCountOptions,
	OAuthClientRecord,
	OAuthGrantRecord,
	OAuthGrantSummary,
	OAuthPage,
	OAuthPageOptions,
} from '../store/types';
import type { OAuthAuthorizationDetail } from './authorization-details';
import { boundLister, boundOf, isOAuthBound, sameBound } from './bound';
import { emitOAuthEvent } from './events';
import type { ServerContext } from './options';
import { createGrantUndo, type OAuthGrantUndo } from './undo-approval';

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
	/** The object the grant is bound to (`approve`'s `bound`); `null` for none. */
	readonly bound: OAuthBound | null;
	/**
	 * The authorization details (RFC 9396) the user allowed, exactly as the
	 * last consent kept them (`approve`'s `authorizationDetails`); `[]` for a
	 * grant that holds none. A copy: changing it leaves the grant as it was.
	 */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	/**
	 * Set by `list`, `listForClient` and `listBound` on a grant whose stored
	 * authorization details cannot be read: `authorizationDetails` is then `[]`
	 * although the grant may hold some. Treat it as holding more than any grant
	 * you compare it with, and offer to revoke it. Absent on every healthy grant.
	 */
	readonly detailsUnreadable?: true;
}

/** What `grants.list` keeps. */
export interface OAuthGrantListOptions {
	/** Only the grants bound to this object. An `object` that is no bound shape keeps none. */
	readonly bound?: OAuthBound;
}

/** One grant of a client, standing or revoked, for an admin screen. */
export interface OAuthClientGrantView extends OAuthGrantView {
	readonly userId: string;
	/** `null` while the grant stands. */
	readonly revokedAt: Date | null;
}

/** The user's side of grants: what they allowed, and taking it back. */
export interface OAuthGrants extends OAuthGrantUndo {
	/** The user's standing grants (not the revoked), oldest first; with `bound`, only those bound to it. */
	list(
		user: OAuthGrantOwner,
		options?: OAuthGrantListOptions,
	): Promise<readonly OAuthGrantView[]>;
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
	 * Revokes the user's standing grants bound to `bound`, and their tokens —
	 * when the user leaves that object — and answers how many; the user's
	 * other grants stand. An `object` that is no bound shape revokes none.
	 */
	revokeAllBound(user: OAuthGrantOwner, bound: OAuthBound): Promise<number>;
	/**
	 * **The object owner's side.** One page of the grants bound to `bound` —
	 * whoever allowed them, standing and revoked — oldest first. An `object`
	 * that is no bound shape has an empty page. A `TypeError` on a store
	 * without the `bound` capability (`listBoundGrants`).
	 */
	listBound(
		bound: OAuthBound,
		options?: OAuthPageOptions,
	): Promise<OAuthPage<OAuthClientGrantView>>;
	/**
	 * **Admin side.** One page of the registered clients, in id order. Throws a
	 * `TypeError` when the store has no `listClients` (the capability is
	 * optional on the port).
	 */
	listClients(
		options?: OAuthPageOptions,
	): Promise<OAuthPage<OAuthClientRecord>>;
	/**
	 * **Admin side.** How many clients are registered: those of
	 * `options.source`, or all of them without. Counted as stored (a lapsed
	 * `metadata` client counts until it is deleted). For a quota or a total,
	 * in place of paging `listClients`. Throws a `TypeError` when the store
	 * has no `countClients` (the capability is optional on the port), or for a
	 * `source` that is neither `'registered'` nor `'metadata'`.
	 */
	countClients(options?: OAuthClientCountOptions): Promise<number>;
	/** **Admin side.** One page of one client's grants, standing and revoked, whatever the user, oldest first. */
	listForClient(
		clientId: string,
		options?: OAuthPageOptions,
	): Promise<OAuthPage<OAuthClientGrantView>>;
	/**
	 * **Admin side.** Revokes every standing grant of a client and the tokens they opened; answers how many grants.
	 *
	 * Revoking a `client_credentials` grant does not cut the client off: its next token request opens a new
	 * grant. Delete the client, drop `client_credentials` from its `grantTypes` or rotate its secret instead.
	 */
	revokeForClient(clientId: string): Promise<number>;
}

function need<
	K extends
		| 'listClients'
		| 'countClients'
		| 'listClientGrants'
		| 'revokeClientGrants',
>(ctx: ServerContext, method: K): NonNullable<ServerContext['store'][K]> {
	const found = ctx.store[method];
	if (found === undefined) {
		throw new TypeError(`the store has no ${method}() method`);
	}
	return found.bind(ctx.store) as NonNullable<ServerContext['store'][K]>;
}

/** The client names of these grants, one read per client. */
async function namesOf(
	ctx: ServerContext,
	grants: readonly OAuthGrantRecord[],
): Promise<Map<string, string | null>> {
	const names = new Map<string, string | null>();
	for (const clientId of new Set(grants.map((g) => g.clientId))) {
		names.set(clientId, (await ctx.store.findClient(clientId))?.name ?? null);
	}
	return names;
}

/** A copy of the details a grant holds, `[]` for none. */
const detailsOf = (grant: OAuthGrantRecord): OAuthAuthorizationDetail[] =>
	structuredClone([...(grant.authorizationDetails ?? [])]);

/** Ending access, and listing it, must not fail on details that cannot be read. */
const MARK = { markUnreadable: true } as const;

/** The mark of an unreadable grant, only when it has it. */
const unreadableOf = (grant: OAuthGrantSummary) =>
	grant.detailsUnreadable === true
		? ({ detailsUnreadable: true } as const)
		: {};

/** A grant as an admin or object owner sees it. */
const clientGrantView = (
	grant: OAuthGrantSummary,
	clientName: string | null,
): OAuthClientGrantView => ({
	id: grant.id,
	userId: grant.userId,
	clientId: grant.clientId,
	clientName,
	resource: grant.resource,
	scopes: [...grant.scopes],
	createdAt: grant.createdAt,
	updatedAt: grant.updatedAt,
	bound: boundOf(grant),
	authorizationDetails: detailsOf(grant),
	...unreadableOf(grant),
	revokedAt: grant.revokedAt,
});

export function createGrants(ctx: ServerContext): OAuthGrants {
	return {
		...createGrantUndo(ctx),
		async list(user, options) {
			const wanted = options?.bound;
			if (wanted !== undefined && !isOAuthBound(wanted)) return [];
			const grants = await ctx.store.listUserGrants(user.id, MARK);
			const standing = grants.filter(
				(grant) =>
					grant.revokedAt === null &&
					(wanted === undefined || sameBound(grant.bound, wanted)),
			);
			const names = await namesOf(ctx, standing);
			return standing.map((grant) => ({
				id: grant.id,
				clientId: grant.clientId,
				clientName: names.get(grant.clientId) ?? null,
				resource: grant.resource,
				scopes: [...grant.scopes],
				createdAt: grant.createdAt,
				updatedAt: grant.updatedAt,
				bound: boundOf(grant),
				authorizationDetails: detailsOf(grant),
				...unreadableOf(grant),
			}));
		},
		async revoke(user, grantId) {
			const grant = await ctx.store.findGrant(grantId, MARK);
			if (grant === null || grant.userId !== user.id) return false;
			await ctx.store.revokeGrant(grantId, ctx.clock.now());
			await emitOAuthEvent(ctx, {
				type: 'oauth.grant.revoked',
				clientId: grant.clientId,
				userId: user.id,
				data: { grantId, reason: 'user' },
			});
			return true;
		},
		async revokeAll(user) {
			const count = await ctx.store.revokeUserGrants(user.id, ctx.clock.now());
			if (count > 0) {
				await emitOAuthEvent(ctx, {
					type: 'oauth.grant.revoked',
					userId: user.id,
					data: { reason: 'user.all', count },
				});
			}
			return count;
		},
		async revokeAllBound(user, bound) {
			if (!isOAuthBound(bound)) return 0;
			const now = ctx.clock.now();
			let revoked = 0;
			for (const grant of await ctx.store.listUserGrants(user.id, MARK)) {
				if (grant.revokedAt !== null || !sameBound(grant.bound, bound)) {
					continue;
				}
				await ctx.store.revokeGrant(grant.id, now);
				revoked += 1;
				await emitOAuthEvent(ctx, {
					type: 'oauth.grant.revoked',
					clientId: grant.clientId,
					userId: user.id,
					data: { grantId: grant.id, reason: 'user.bound' },
				});
			}
			return revoked;
		},
		async listBound(bound, options) {
			const list = boundLister(ctx, 'grants.listBound');
			oauthPageLimit(options);
			if (!isOAuthBound(bound)) return { items: [], nextCursor: null };
			const page = await list({ type: bound.type, id: bound.id }, options);
			const names = await namesOf(ctx, page.items);
			return {
				nextCursor: page.nextCursor,
				items: page.items.map((grant) =>
					clientGrantView(grant, names.get(grant.clientId) ?? null),
				),
			};
		},
		async listClients(options) {
			oauthPageLimit(options);
			return need(ctx, 'listClients')(options);
		},
		async countClients(options) {
			oauthClientCountSource(options);
			return need(ctx, 'countClients')(options);
		},
		async listForClient(clientId, options) {
			oauthPageLimit(options);
			const page = await need(ctx, 'listClientGrants')(clientId, options);
			const name = (await ctx.store.findClient(clientId))?.name ?? null;
			return {
				nextCursor: page.nextCursor,
				items: page.items.map((grant) => clientGrantView(grant, name)),
			};
		},
		async revokeForClient(clientId) {
			const count = await need(ctx, 'revokeClientGrants')(
				clientId,
				ctx.clock.now(),
			);
			if (count > 0) {
				await emitOAuthEvent(ctx, {
					type: 'oauth.grant.revoked',
					clientId,
					data: { reason: 'client', count },
				});
			}
			return count;
		},
	};
}
