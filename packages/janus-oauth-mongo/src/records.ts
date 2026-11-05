import type { Id } from '@softistx/janus';
import type {
	OAuthAccessTokenRecord,
	OAuthAuthorizationRequestRecord,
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

// Each record is rebuilt field by field, never spread from a document: a
// spread would hand the server `_id` and the `id` getter `@softistx/mongo` adds,
// and the port's records are exactly what it declares. Lists and dates are
// copied in both directions, so neither side can reach the other's.

const date = (value: Date): Date => new Date(value.getTime());
const dateOrNull = (value: Date | null): Date | null =>
	value === null ? null : date(value);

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
});

export const toClient = (d: ClientDocument): OAuthClientRecord => ({
	id: d._id,
	name: d.name,
	redirectUris: [...d.redirectUris],
	source: d.source,
	createdAt: date(d.createdAt),
	expiresAt: dateOrNull(d.expiresAt),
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
});
