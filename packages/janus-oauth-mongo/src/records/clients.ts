import type {
	OAuthClientGrantType,
	OAuthClientRecord,
} from '@softistx/janus-oauth';
import type { DocumentOf } from '@softistx/mongo';
import type { oauthClients } from '../collections';
import { date, dateOrNull } from '../record-fields';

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

/** The authorization details types a client has, only when it has them (an empty list stays empty). */
const detailsTypes = (r: {
	readonly authorizationDetailsTypes?: readonly string[] | undefined;
}) =>
	r.authorizationDetailsTypes === undefined
		? {}
		: { authorizationDetailsTypes: [...r.authorizationDetailsTypes] };

/** The `client_credentials` scope lists a client has, only the ones it has (an empty list stays empty). */
const credentialScopes = (r: {
	readonly allowedScopes?: readonly string[] | undefined;
	readonly defaultScopes?: readonly string[] | undefined;
}) => ({
	...(r.allowedScopes === undefined
		? {}
		: { allowedScopes: [...r.allowedScopes] }),
	...(r.defaultScopes === undefined
		? {}
		: { defaultScopes: [...r.defaultScopes] }),
});

/** The post-logout redirect URIs a client has, only when it has them (an empty list stays empty). */
const postLogoutUris = (r: {
	readonly postLogoutRedirectUris?: readonly string[] | undefined;
}) =>
	r.postLogoutRedirectUris === undefined
		? {}
		: { postLogoutRedirectUris: [...r.postLogoutRedirectUris] };

/** The back-channel logout fields of a client, only the ones it has (`false` stays `false`). */
const backchannel = (r: {
	readonly backchannelLogoutUri?: string | undefined;
	readonly backchannelLogoutSessionRequired?: boolean | undefined;
}) => ({
	...(r.backchannelLogoutUri === undefined
		? {}
		: { backchannelLogoutUri: r.backchannelLogoutUri }),
	...(r.backchannelLogoutSessionRequired === undefined
		? {}
		: {
				backchannelLogoutSessionRequired: r.backchannelLogoutSessionRequired,
			}),
});

export type ClientDocument = DocumentOf<typeof oauthClients>;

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
	...detailsTypes(r),
	...credentialScopes(r),
	...postLogoutUris(r),
	...backchannel(r),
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
	...detailsTypes(d),
	...credentialScopes(d),
	...postLogoutUris(d),
	...backchannel(d),
});
