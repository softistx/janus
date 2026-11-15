import type { Id } from '@softistx/janus';
import type {
	OAuthAccessTokenRecord,
	OAuthAuthorizationRequestRecord,
	OAuthClientGrantType,
	OAuthClientRecord,
	OAuthCodeRecord,
	OAuthGrantRecord,
	OAuthRefreshTokenRecord,
} from '@softistx/janus-oauth';
import type { DocumentOf } from '@softistx/mongo';
import type {
	oauthAccessTokens,
	oauthClients,
	oauthCodes,
	oauthGrants,
	oauthRefreshTokens,
	oauthRequests,
} from './collections';

import { date, dateOrNull, dpopJkt, jkt, openId } from './record-fields';

// Each record is rebuilt field by field, never spread from a document: a
// spread would hand the server `_id` and the `id` getter `@softistx/mongo` adds,
// and the port's records are exactly what it declares. Lists and dates are
// copied in both directions, so neither side can reach the other's.

/** The client's authentication fields, only those it has. */
const clientAuth = (r: {
	readonly tokenEndpointAuthMethod?: 'none' | 'client_secret_basic' | undefined;
	readonly secretHash?: string | undefined;
}) => ({
	...(r.tokenEndpointAuthMethod === undefined
		? {}
		: { tokenEndpointAuthMethod: r.tokenEndpointAuthMethod }),
	...(r.secretHash === undefined ? {} : { secretHash: r.secretHash }),
});

/** The grant types a client has, only when it has them. */
const grantTypes = (r: {
	readonly grantTypes?: readonly OAuthClientGrantType[] | undefined;
}) => (r.grantTypes === undefined ? {} : { grantTypes: [...r.grantTypes] });

/** The pushed-request flag of a client, only when it has one (`false` stays `false`). */
const requirePar = (r: {
	readonly requirePushedAuthorizationRequests?: boolean | undefined;
}) =>
	r.requirePushedAuthorizationRequests === undefined
		? {}
		: {
				requirePushedAuthorizationRequests:
					r.requirePushedAuthorizationRequests,
			};

/** The DPoP flag of a client, only when it has one (`false` stays `false`). */
const dpopBound = (r: {
	readonly dpopBoundAccessTokens?: boolean | undefined;
}) =>
	r.dpopBoundAccessTokens === undefined
		? {}
		: { dpopBoundAccessTokens: r.dpopBoundAccessTokens };

export type ClientDocument = DocumentOf<typeof oauthClients>;
export type RequestDocument = DocumentOf<typeof oauthRequests>;
export type CodeDocument = DocumentOf<typeof oauthCodes>;
export type GrantDocument = DocumentOf<typeof oauthGrants>;
export type AccessDocument = DocumentOf<typeof oauthAccessTokens>;
export type RefreshDocument = DocumentOf<typeof oauthRefreshTokens>;

export const toClientDocument = (r: OAuthClientRecord): ClientDocument => ({
	_id: r.id,
	name: r.name,
	redirectUris: [...r.redirectUris],
	source: r.source,
	createdAt: date(r.createdAt),
	expiresAt: dateOrNull(r.expiresAt),
	...clientAuth(r),
	...grantTypes(r),
	...requirePar(r),
	...dpopBound(r),
});

export const toClient = (d: ClientDocument): OAuthClientRecord => ({
	id: d._id,
	name: d.name,
	redirectUris: [...d.redirectUris],
	source: d.source,
	createdAt: date(d.createdAt),
	expiresAt: dateOrNull(d.expiresAt),
	...clientAuth(d),
	...grantTypes(d),
	...requirePar(d),
	...dpopBound(d),
});

export const toRequestDocument = (
	r: OAuthAuthorizationRequestRecord,
): RequestDocument => ({
	_id: r.id,
	clientId: r.clientId,
	redirectUri: r.redirectUri,
	resource: r.resource,
	scopes: [...r.scopes],
	state: r.state,
	...(r.nonce === undefined ? {} : { nonce: r.nonce }),
	...dpopJkt(r),
	codeChallenge: r.codeChallenge,
	codeChallengeMethod: r.codeChallengeMethod,
	createdAt: date(r.createdAt),
	expiresAt: date(r.expiresAt),
});

export const toRequest = (
	d: RequestDocument,
): OAuthAuthorizationRequestRecord => ({
	id: d._id,
	clientId: d.clientId,
	redirectUri: d.redirectUri,
	resource: d.resource,
	scopes: [...d.scopes],
	state: d.state,
	...(d.nonce === undefined ? {} : { nonce: d.nonce }),
	...dpopJkt(d),
	codeChallenge: d.codeChallenge,
	codeChallengeMethod: d.codeChallengeMethod,
	createdAt: date(d.createdAt),
	expiresAt: date(d.expiresAt),
});

export const toCodeDocument = (r: OAuthCodeRecord): CodeDocument => ({
	_id: r.codeHash,
	clientId: r.clientId,
	userId: r.userId,
	grantId: r.grantId,
	redirectUri: r.redirectUri,
	resource: r.resource,
	scopes: [...r.scopes],
	codeChallenge: r.codeChallenge,
	codeChallengeMethod: r.codeChallengeMethod,
	createdAt: date(r.createdAt),
	expiresAt: date(r.expiresAt),
	consumedAt: dateOrNull(r.consumedAt),
	...dpopJkt(r),
	...openId(r),
});

export const toCode = (d: CodeDocument): OAuthCodeRecord => ({
	codeHash: d._id,
	clientId: d.clientId,
	userId: d.userId as Id,
	grantId: d.grantId,
	redirectUri: d.redirectUri,
	resource: d.resource,
	scopes: [...d.scopes],
	codeChallenge: d.codeChallenge,
	codeChallengeMethod: d.codeChallengeMethod,
	createdAt: date(d.createdAt),
	expiresAt: date(d.expiresAt),
	consumedAt: dateOrNull(d.consumedAt),
	...dpopJkt(d),
	...openId(d),
});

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
});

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
	...openId(d),
});
