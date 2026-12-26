/**
 * The token endpoint's answer, and the `tokenResponse` hook that may add
 * fields to it (how an OpenID Provider adds `id_token`).
 */

import type {
	OAuthClientGrantType,
	OAuthGrantRecord,
	OAuthOpenIdFields,
} from '../store/types';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import { clientInfo, type OAuthClientInfo } from './client-auth';
import { clientSubject, type OAuthSubjectType } from './client-subject';
import { resolveClient } from './clients';
import { OAuthError } from './errors';
import type { OAuthTokenResponse } from './exchange';
import type { ServerContext } from './options';
import type { MintedTokens } from './tokens';
import { usableGrant } from './usable-grant';

/** The fields of RFC 6749 §5.1 (and `authorization_details`, RFC 9396 §7) the server owns: the hook cannot set them. */
export const STANDARD_TOKEN_FIELDS = [
	'access_token',
	'token_type',
	'expires_in',
	'refresh_token',
	'scope',
	'authorization_details',
] as const;

/**
 * What the `tokenResponse` hook is given: data only. The tokens are minted
 * and not yet stored, so a hook that throws leaves no token behind.
 */
export interface OAuthTokenResponseContext extends OAuthOpenIdFields {
	readonly grantType: OAuthClientGrantType;
	/** The tokens about to be answered, as the client will receive them. */
	readonly tokens: {
		readonly accessToken: string;
		/** `null` when none was minted. */
		readonly refreshToken: string | null;
		/** Seconds. */
		readonly expiresIn: number;
		/** Space-separated, as answered. */
		readonly scope: string;
	};
	readonly client: OAuthClientInfo;
	/** The server's issuer: what an `id_token` hook checks its provider against. */
	readonly issuer: string;
	/**
	 * The user the tokens are for. For a client-only token (`subjectType`
	 * `'client'`, the `client_credentials` grant) there is no user: `id` is the
	 * client's own id, and a hook that needs a person checks `subjectType`
	 * first.
	 */
	readonly user: { readonly id: string };
	/** Whom the tokens are about: `'client'` for the `client_credentials` grant. Absent means `'user'`. */
	readonly subjectType?: OAuthSubjectType;
	/** The scopes of the access token. */
	readonly scopes: readonly string[];
	/** The authorization details (RFC 9396) of the access token, `[]` for none; a copy. */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	readonly resource: string;
	readonly grant: OAuthGrantRecord;
	/** When the tokens are issued: the server's clock. */
	readonly issuedAt: Date;
}

/** The extra fields to add to the answer, or nothing. A promise is awaited. */
export type OAuthTokenResponseHook = (
	context: OAuthTokenResponseContext,
) =>
	| Readonly<Record<string, unknown>>
	| undefined
	| Promise<Readonly<Record<string, unknown>> | undefined>;

/** What the record the tokens were minted from carries. */
export interface TokenResponseInput extends OAuthOpenIdFields {
	readonly grantType: OAuthTokenResponseContext['grantType'];
	readonly grantId: string;
	readonly userId: string;
	readonly clientId: string;
	readonly resource: string;
	readonly now: Date;
}

function extrasOf(returned: unknown): Readonly<Record<string, unknown>> {
	if (returned === undefined) return {};
	if (
		typeof returned !== 'object' ||
		returned === null ||
		Array.isArray(returned)
	) {
		throw new TypeError(
			'createOAuthServer: the tokenResponse hook must return an object of extra fields, or nothing',
		);
	}
	const reserved = Object.keys(returned).find((key) =>
		(STANDARD_TOKEN_FIELDS as readonly string[]).includes(key),
	);
	if (reserved !== undefined) {
		throw new TypeError(
			`createOAuthServer: the tokenResponse hook returned "${reserved}", a standard token field it may not set`,
		);
	}
	return returned as Readonly<Record<string, unknown>>;
}

/** A copy, so a hook cannot mutate the record a store holds. */
const copyOfGrant = (grant: OAuthGrantRecord): OAuthGrantRecord => ({
	...grant,
	scopes: [...grant.scopes],
	createdAt: new Date(grant.createdAt.getTime()),
	updatedAt: new Date(grant.updatedAt.getTime()),
	revokedAt:
		grant.revokedAt === null ? null : new Date(grant.revokedAt.getTime()),
});

/** The token endpoint's answer (RFC 6749 §5.1) for freshly minted tokens, with the hook's extra fields. */
export async function tokenResponse(
	ctx: ServerContext,
	tokens: MintedTokens,
	input: TokenResponseInput,
): Promise<OAuthTokenResponse> {
	// The access token's own scopes: a `scopes` hook may have narrowed them.
	const scopes = tokens.pair.accessToken.scopes;
	const details = tokens.pair.accessToken.authorizationDetails ?? [];
	const standard: OAuthTokenResponse = {
		access_token: tokens.accessToken,
		token_type: tokens.pair.accessToken.jkt === undefined ? 'Bearer' : 'DPoP',
		expires_in: Math.floor(
			(tokens.pair.accessToken.expiresAt.getTime() - input.now.getTime()) /
				1000,
		),
		...(tokens.refreshToken === null
			? {}
			: { refresh_token: tokens.refreshToken }),
		scope: scopes.join(' '),
		...(details.length === 0
			? {}
			: { authorization_details: structuredClone([...details]) }),
	};
	if (ctx.tokenResponse === null) return standard;

	const [client, found] = await Promise.all([
		resolveClient(ctx, input.clientId),
		ctx.store.findGrant(input.grantId),
	]);
	const grant = usableGrant(found, 'findGrant');
	if (client === null || grant === null) {
		throw new OAuthError('invalid_grant', 'the client or the grant is gone');
	}
	const extras = extrasOf(
		await ctx.tokenResponse({
			grantType: input.grantType,
			tokens: {
				accessToken: standard.access_token,
				refreshToken: standard.refresh_token ?? null,
				expiresIn: standard.expires_in,
				scope: standard.scope,
			},
			client: clientInfo(client),
			issuer: ctx.issuer,
			user: { id: input.userId },
			...clientSubject({
				userId: input.userId,
				clientId: input.clientId,
			}),
			scopes: [...scopes],
			authorizationDetails: structuredClone([...details]),
			resource: input.resource,
			grant: copyOfGrant(grant),
			issuedAt: input.now,
			...(input.nonce === undefined ? {} : { nonce: input.nonce }),
			...(input.authTime === undefined ? {} : { authTime: input.authTime }),
			...(input.amr === undefined ? {} : { amr: [...input.amr] }),
			...(input.acr === undefined ? {} : { acr: input.acr }),
			...(input.sid === undefined ? {} : { sid: input.sid }),
		}),
	);
	return { ...extras, ...standard };
}
