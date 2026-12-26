import type { Id } from '@softistx/janus';
import type {
	OAuthGrantRecord,
	OAuthGrantSummary,
} from '@softistx/janus-oauth';
import type { DocumentOf } from '@softistx/mongo';
import type { oauthGrants } from '../collections';
import {
	detailsFromDocument,
	detailsToDocument,
	readDetails,
} from '../details-field';
import { date, dateOrNull } from '../record-fields';

export type GrantDocument = DocumentOf<typeof oauthGrants>;

export const toGrantDocument = (r: OAuthGrantRecord): GrantDocument => ({
	_id: r.id,
	userId: r.userId,
	clientId: r.clientId,
	resource: r.resource,
	scopes: [...r.scopes],
	createdAt: date(r.createdAt),
	updatedAt: date(r.updatedAt),
	revokedAt: dateOrNull(r.revokedAt),
	...(r.bound === undefined
		? {}
		: { bound: { type: r.bound.type, id: r.bound.id } }),
	...detailsToDocument(r),
});

/** Everything of a grant but its authorization details. */
const withoutDetails = (d: GrantDocument): OAuthGrantRecord => ({
	id: d._id,
	userId: d.userId as Id,
	clientId: d.clientId,
	resource: d.resource,
	scopes: [...d.scopes],
	createdAt: date(d.createdAt),
	updatedAt: date(d.updatedAt),
	revokedAt: dateOrNull(d.revokedAt),
	...(d.bound === undefined
		? {}
		: { bound: { type: d.bound.type, id: d.bound.id } }),
});

export const toGrant = (d: GrantDocument): OAuthGrantRecord => ({
	...withoutDetails(d),
	...detailsFromDocument(d),
});

/** A grant whose unreadable details are marked rather than refused: to end its access, or list it. */
export const toGrantSummary = (d: GrantDocument): OAuthGrantSummary => ({
	...withoutDetails(d),
	...(readDetails(d) ?? { detailsUnreadable: true }),
});

/**
 * A grant read on its own. A revoked one passes no detail on, so details that
 * cannot be read stop neither a new consent nor an `invalid_grant`.
 */
export const toReadGrant = (d: GrantDocument): OAuthGrantRecord =>
	d.revokedAt === null ? toGrant(d) : toGrantSummary(d);
