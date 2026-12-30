/**
 * Authorization: validate a request (`authorize`), show it (`request`,
 * `consent`), then decide it (`approve`, `deny`). Headless: the application
 * renders the consent screen between the two.
 */

import { mintOAuthSecret } from '../secrets';
import type {
	OAuthAuthorizationRequestRecord,
	OAuthClientRecord,
} from '../store/types';
import { assertRequestDetailsStored } from './authorization-details/stored';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import {
	checkAuthorizationParams,
	checkRedirectUri,
	checkState,
} from './authorize-params';
import { requiredFor } from './client-requirement';
import { resolveClient } from './clients';
import { fail, OAuthError, type OAuthErrorCode } from './errors';
import type { ServerContext } from './options';
import { redeemPushedRequest } from './par/redeem';
import { isPushedId } from './par/request-uri';
import { type OAuthParams, param, redirectWith } from './params';

/** An authorization request waiting for the user's decision: what a consent screen shows. */
export interface AuthorizationView {
	/** Name it in the consent form's action; not a secret. */
	readonly requestId: string;
	/**
	 * When the pending request was made. For a pushed request (PAR) it is the
	 * time `/authorize` redeemed the `request_uri`, not the time of the push.
	 */
	readonly createdAt: Date;
	readonly client: { readonly id: string; readonly name: string };
	readonly resource: string;
	/** The scopes the client asked for; `approve` may allow a subset. */
	readonly scopes: readonly string[];
	/**
	 * The authorization details (RFC 9396) the client asked for, validated:
	 * `[]` when it asked for none. **Render every one** on the consent screen:
	 * `approve` may allow fewer (`authorizationDetails`), never more, and
	 * allows all of them by default, so a detail the user never saw is
	 * approved unseen.
	 */
	readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
	readonly redirectUri: string;
	/**
	 * The `acr_values` the client asked for, in its order (OpenID Connect Core
	 * §3.1.2.1): `[]` for none. The package only keeps them; the application
	 * decides what proof to demand before it approves.
	 */
	readonly acrValues: readonly string[];
	/** The `max_age` in seconds, or `null`: demand a sign-in at most that old. Not enforced here. */
	readonly maxAge: number | null;
	/** The `prompt` values the client asked for (`login`, `consent`, `select_account`, `none`): `[]` for none. Not enforced here; `none` is not handled. */
	readonly prompt: readonly string[];
	/** The `login_hint`, or `null`: route or prefill the sign-in with it. */
	readonly loginHint: string | null;
	readonly expiresAt: Date;
}

function view(
	request: OAuthAuthorizationRequestRecord,
	client: OAuthClientRecord,
): AuthorizationView {
	return {
		requestId: request.id,
		createdAt: request.createdAt,
		client: { id: client.id, name: client.name },
		resource: request.resource,
		scopes: [...request.scopes],
		authorizationDetails: structuredClone(request.authorizationDetails ?? []),
		redirectUri: request.redirectUri,
		acrValues: [...(request.acrValues ?? [])],
		maxAge: request.maxAge ?? null,
		prompt: [...(request.prompt ?? [])],
		loginHint: request.loginHint ?? null,
		expiresAt: request.expiresAt,
	};
}

/** An error redirected to the client's checked redirect URI (RFC 6749 §4.1.2.1, RFC 9207). */
function redirected(
	ctx: ServerContext,
	redirectUri: string,
	state: string | null | undefined,
	code: OAuthErrorCode,
	description: string,
): OAuthError {
	return new OAuthError(code, description, {
		redirectTo: redirectWith(redirectUri, {
			error: code,
			error_description: description,
			state,
			iss: ctx.issuer,
		}),
	});
}

export async function authorize(
	ctx: ServerContext,
	params: OAuthParams,
): Promise<AuthorizationView> {
	// Until the client and its redirect URI are checked, an error is shown, never redirected.
	const requestUri = param(params, 'request_uri', fail('invalid_request_uri'));
	if (requestUri !== undefined) {
		// RFC 9126 §4: the pushed values stand alone, every other parameter is ignored.
		const redeemed = await redeemPushedRequest(ctx, params, requestUri);
		return view(redeemed.record, redeemed.client);
	}
	const clientId = param(params, 'client_id', fail('invalid_request'));
	if (clientId === undefined) {
		throw fail('invalid_request')('client_id is required');
	}
	const client = await resolveClient(ctx, clientId);
	if (client === null) throw fail('invalid_client')('unknown client');
	// The server option, or the client's own flag: a client that requires PAR on a
	// server with PAR off cannot be served, so it is refused here the same way.
	const clientRequires = client.requirePushedAuthorizationRequests === true;
	if (
		clientRequires ||
		(ctx.par !== null && requiredFor(ctx.par.required, client))
	) {
		const redirectUri = checkRedirectUri(client, params);
		const state = checkState(params);
		throw redirected(
			ctx,
			redirectUri,
			state,
			'invalid_request',
			ctx.par === null
				? 'this client requires pushed authorization requests, which this server does not offer'
				: 'pushed authorization request required: push the request to the pushed authorization request endpoint first',
		);
	}
	const checked = await checkAuthorizationParams(
		ctx,
		client,
		params,
		(redirectUri, state) => (code) => (description) =>
			redirected(ctx, redirectUri, state, code, description),
	);

	const now = ctx.clock.now();
	const record: OAuthAuthorizationRequestRecord = {
		id: mintOAuthSecret(),
		clientId: client.id,
		redirectUri: checked.redirectUri,
		resource: checked.resource,
		scopes: checked.scopes,
		...(checked.authorizationDetails.length === 0
			? {}
			: { authorizationDetails: checked.authorizationDetails }),
		state: checked.state,
		...(checked.nonce === undefined ? {} : { nonce: checked.nonce }),
		...(checked.acrValues === undefined
			? {}
			: { acrValues: checked.acrValues }),
		...(checked.maxAge === undefined ? {} : { maxAge: checked.maxAge }),
		...(checked.prompt === undefined ? {} : { prompt: checked.prompt }),
		...(checked.loginHint === undefined
			? {}
			: { loginHint: checked.loginHint }),
		codeChallenge: checked.challenge,
		codeChallengeMethod: 'S256',
		...(checked.dpopJkt === undefined ? {} : { dpopJkt: checked.dpopJkt }),
		createdAt: now,
		expiresAt: new Date(now.getTime() + ctx.requestMs),
	};
	await ctx.store.insertAuthorizationRequest(record);
	await assertRequestDetailsStored(
		ctx,
		record.id,
		checked.authorizationDetails,
	);
	return view(record, client);
}

/** The pending request `id` names, or `null` when it is unknown, decided, or lapsed. */
export async function request(
	ctx: ServerContext,
	id: string,
): Promise<AuthorizationView | null> {
	if (isPushedId(id)) return null;
	const record = await ctx.store.findAuthorizationRequest(id);
	if (record === null || record.expiresAt <= ctx.clock.now()) return null;
	const client = await ctx.store.findClient(record.clientId);
	return client === null ? null : view(record, client);
}
