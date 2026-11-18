import type { Id } from '@softistx/janus';
import type {
	OAuthAuthorizationRequestRecord,
	OAuthCodeRecord,
} from '@softistx/janus-oauth';
import type { DocumentOf } from '@softistx/mongo';
import type { oauthCodes, oauthRequests } from '../collections';
import { detailsFromDocument, detailsToDocument } from '../details-field';
import {
	authenticationHints,
	date,
	dateOrNull,
	dpopJkt,
	openId,
} from '../record-fields';

export type RequestDocument = DocumentOf<typeof oauthRequests>;
export type CodeDocument = DocumentOf<typeof oauthCodes>;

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
	...detailsToDocument(r),
	...authenticationHints(r),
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
	...detailsFromDocument(d),
	...authenticationHints(d),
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
	...detailsToDocument(r),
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
	...detailsFromDocument(d),
	...openId(d),
});
