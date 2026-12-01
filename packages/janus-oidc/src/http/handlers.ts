/** The two handlers over a `ServerSource`; each is one function. */

import type { OAuthHandler } from '@softistx/janus-oauth';
import type { ScopeClaimsOf } from '../claims/scopes';
import type { OidcClaims, OidcClaimsContext, OidcSubject } from '../types';
import { discoveryDocument } from './discovery';
import { type EndSessionContext, endSessionHandler } from './end-session';
import { methodNotAllowed, notFound } from './respond';
import type { ServerSource } from './source';
import { discoveryPath, endSessionUrl, userinfoUrl } from './urls';
import { userinfo } from './userinfo';

export interface HandlerContext {
	readonly scopeClaims: ScopeClaimsOf;
	readonly claims: (
		user: OidcSubject,
		scopes: readonly string[],
		context: OidcClaimsContext,
	) => OidcClaims | Promise<OidcClaims>;
	readonly userinfoPath: string | undefined;
	/** RP-initiated logout: its hooks and where it is served; `null` when `endSession` is not set. */
	readonly endSession:
		| (EndSessionContext & { readonly path: string | undefined })
		| null;
	/** The `acr_values_supported` discovery publishes; empty publishes none. */
	readonly acrValuesSupported: readonly string[];
	/** Whether `backchannelLogout` is set: discovery advertises it. */
	readonly backchannelLogout: boolean;
	/** The issuers a `tokenResponse` hook was made for: a server of another one signs no ID Token. */
	readonly hooked: ReadonlySet<string>;
}

async function serverOf(
	ctx: HandlerContext,
	source: ServerSource,
	request: Request,
) {
	const oauth = await source.serverFor(request);
	if (oauth !== null && !ctx.hooked.has(oauth.issuer)) {
		throw new Error(
			`createOidcProvider: no tokenResponse hook was made for this server's issuer: pass provider.tokenResponse({ issuer, keys }) to its createOAuthServer`,
		);
	}
	return oauth;
}

export function discoveryHandler(
	ctx: HandlerContext,
	source: ServerSource,
): OAuthHandler {
	return async (request) => {
		if (request.method !== 'GET') return methodNotAllowed('GET');
		const oauth = await serverOf(ctx, source, request);
		if (
			oauth === null ||
			new URL(request.url).pathname !== discoveryPath(oauth.issuer)
		) {
			return notFound();
		}
		return discoveryDocument(
			ctx,
			oauth,
			await source.metadata(request, oauth),
			userinfoUrl(oauth.issuer, ctx.userinfoPath).href,
			ctx.endSession === null
				? null
				: endSessionUrl(oauth.issuer, ctx.endSession.path).href,
		);
	};
}

export function userinfoHandler(
	ctx: HandlerContext,
	source: ServerSource,
): OAuthHandler {
	return async (request) => {
		const oauth = await serverOf(ctx, source, request);
		if (oauth === null) return notFound();
		return userinfo(ctx, oauth, source.resource(oauth), request);
	};
}

/** The end-session handler; every request is a 404 while `endSession` is not set. */
export function endSessionRouteHandler(
	ctx: HandlerContext,
	source: ServerSource,
): OAuthHandler {
	return async (request) => {
		const oauth = await serverOf(ctx, source, request);
		if (oauth === null || ctx.endSession === null) return notFound();
		return endSessionHandler(ctx.endSession, oauth, request);
	};
}
