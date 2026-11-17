import type { Id } from '@softistx/janus';
import type { OAuthGrantRecord } from '@softistx/janus-oauth';
import type { DocumentOf } from '@softistx/mongo';
import type { oauthGrants } from '../collections';
import { detailsFromDocument, detailsToDocument } from '../details-field';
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

export const toGrant = (d: GrantDocument): OAuthGrantRecord => ({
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
	...detailsFromDocument(d),
});
