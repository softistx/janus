import type { Id } from '@softistx/janus';
import type {
	OAuthAccessTokenRecord,
	OAuthRefreshTokenRecord,
} from '@softistx/janus-oauth';
import type { DocumentOf } from '@softistx/mongo';
import type { oauthAccessTokens, oauthRefreshTokens } from '../collections';
import { detailsFromDocument, detailsToDocument } from '../details-field';
import { actor, chain, date, dateOrNull, jkt, openId } from '../record-fields';

export type AccessDocument = DocumentOf<typeof oauthAccessTokens>;
export type RefreshDocument = DocumentOf<typeof oauthRefreshTokens>;

export const toAccessDocument = (
	r: OAuthAccessTokenRecord,
): AccessDocument => ({
	_id: r.tokenHash,
	grantId: r.grantId,
	userId: r.userId,
	clientId: r.clientId,
	resource: r.resource,
	scopes: [...r.scopes],
	createdAt: date(r.createdAt),
	expiresAt: date(r.expiresAt),
	revokedAt: dateOrNull(r.revokedAt),
	...jkt(r),
	...chain(r),
	...actor(r),
	...detailsToDocument(r),
	...openId(r),
});

export const toAccess = (d: AccessDocument): OAuthAccessTokenRecord => ({
	tokenHash: d._id,
	grantId: d.grantId,
	userId: d.userId as Id,
	clientId: d.clientId,
	resource: d.resource,
	scopes: [...d.scopes],
	createdAt: date(d.createdAt),
	expiresAt: date(d.expiresAt),
	revokedAt: dateOrNull(d.revokedAt),
	...jkt(d),
	...chain(d),
	...actor(d),
	...detailsFromDocument(d),
	...openId(d),
});

export const toRefreshDocument = (
	r: OAuthRefreshTokenRecord,
): RefreshDocument => ({
	_id: r.tokenHash,
	grantId: r.grantId,
	userId: r.userId,
	clientId: r.clientId,
	resource: r.resource,
	scopes: [...r.scopes],
	createdAt: date(r.createdAt),
	expiresAt: date(r.expiresAt),
	absoluteExpiresAt: date(r.absoluteExpiresAt),
	rotatedAt: dateOrNull(r.rotatedAt),
	revokedAt: dateOrNull(r.revokedAt),
	...jkt(r),
	...chain(r),
	...detailsToDocument(r),
	...openId(r),
});

export const toRefresh = (d: RefreshDocument): OAuthRefreshTokenRecord => ({
	tokenHash: d._id,
	grantId: d.grantId,
	userId: d.userId as Id,
	clientId: d.clientId,
	resource: d.resource,
	scopes: [...d.scopes],
	createdAt: date(d.createdAt),
	expiresAt: date(d.expiresAt),
	absoluteExpiresAt: date(d.absoluteExpiresAt),
	rotatedAt: dateOrNull(d.rotatedAt),
	revokedAt: dateOrNull(d.revokedAt),
	...jkt(d),
	...chain(d),
	...detailsFromDocument(d),
	...openId(d),
});
