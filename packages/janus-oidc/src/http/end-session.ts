/** The end-session endpoint (OpenID Connect RP-Initiated Logout 1.0 §2-3): GET and POST. */

import {
	type OAuthClientInfo,
	OAuthError,
	type OAuthServer,
} from '@softistx/janus-oauth';
import {
	type EndSessionRefusalReason,
	END_SESSION_REFUSAL_REASONS as REASON,
} from '../end-session-refusal';
import { type IdTokenHint, readHint } from '../id-token/hint';
import type { OidcConfirmReason, OidcEndSessionOptions } from '../types';
import { privateJson, redirect } from './respond';
import { defaultRedirectUrl } from './urls';

/** A 400 `invalid_request` carrying its stable `error_reason`. */
function refuse(
	reason: EndSessionRefusalReason,
	description: string,
	status = 400,
	headers: Readonly<Record<string, string>> = {},
): Response {
	return privateJson(
		{
			error: 'invalid_request',
			error_description: description,
			error_reason: reason,
		},
		status,
		headers,
	);
}

/** What the endpoint needs: the application's hooks. */
export interface EndSessionContext {
	readonly hooks: OidcEndSessionOptions;
}

interface LogoutParams {
	readonly idTokenHint?: string;
	readonly clientId?: string;
	readonly postLogoutRedirectUri?: string;
	readonly state?: string;
	readonly logoutHint?: string;
	readonly uiLocales?: string;
}

const NAMES = {
	idTokenHint: 'id_token_hint',
	clientId: 'client_id',
	postLogoutRedirectUri: 'post_logout_redirect_uri',
	state: 'state',
	logoutHint: 'logout_hint',
	uiLocales: 'ui_locales',
} as const;

const NOT_REGISTERED =
	'post_logout_redirect_uri is not registered for this client: no redirect is made';

/** 16 KiB, as the token endpoint: a logout request is a few hundred bytes. */
const MAX_BODY_BYTES = 16 * 1024;

/** The body as text, or `null` past the cap (read as it streams, never whole). */
async function cappedText(request: Request): Promise<string | null> {
	const reader = request.clone().body?.getReader();
	if (reader === undefined) return '';
	const decoder = new TextDecoder();
	let size = 0;
	let text = '';
	for (;;) {
		const { done, value } = await reader.read();
		if (done) return text + decoder.decode();
		size += value.byteLength;
		if (size > MAX_BODY_BYTES) {
			await reader.cancel();
			return null;
		}
		text += decoder.decode(value, { stream: true });
	}
}

/** The request's parameters: the query of a GET, the form of a POST. A repeated one is `invalid_request`. */
async function paramsOf(request: Request): Promise<LogoutParams | Response> {
	let source: URLSearchParams;
	if (request.method === 'GET') {
		source = new URL(request.url).searchParams;
	} else {
		const type = request.headers.get('content-type') ?? '';
		if (!type.toLowerCase().startsWith('application/x-www-form-urlencoded')) {
			return refuse(
				REASON.unsupportedContentType,
				'send the parameters as application/x-www-form-urlencoded',
			);
		}
		const body = await cappedText(request);
		if (body === null)
			return refuse(REASON.bodyTooLarge, 'the body is too large');
		source = new URLSearchParams(body);
	}
	const found: Record<string, string> = {};
	for (const [key, name] of Object.entries(NAMES)) {
		const values = source.getAll(name);
		if (values.length > 1)
			return refuse(REASON.repeatedParameter, `${name} must not be repeated`);
		if (values[0] !== undefined && values[0] !== '') found[key] = values[0];
	}
	return found;
}

/** The client the logout is for: `client_id`, else the hint's single audience. `null` when the hint contradicts `client_id`. */
function clientOf(
	params: LogoutParams,
	hint: IdTokenHint | null,
): string | null {
	if (hint === null) return params.clientId ?? null;
	if (params.clientId !== undefined) {
		return hint.audiences.includes(params.clientId) ? params.clientId : null;
	}
	return hint.audiences.length === 1 ? (hint.audiences[0] ?? null) : null;
}

/** `post_logout_redirect_uri` with `state`, once exactly registered for the client; a refusal otherwise, naming no cause beyond the parameter. */
async function registeredRedirect(
	oauth: OAuthServer,
	params: LogoutParams,
	clientId: string | null,
	uri: string,
): Promise<string | Response> {
	let client: OAuthClientInfo | null = null;
	if (clientId !== null) {
		try {
			client = await oauth.client(clientId);
		} catch (error) {
			// a client known by a metadata document that cannot be used (invalid_client)
			if (!(error instanceof OAuthError)) throw error;
		}
	}
	if (client === null) {
		return refuse(REASON.unknownClient, NOT_REGISTERED);
	}
	if (!(client.postLogoutRedirectUris ?? []).includes(uri)) {
		return refuse(REASON.redirectNotRegistered, NOT_REGISTERED);
	}
	const target = new URL(uri);
	if (params.state !== undefined)
		target.searchParams.set('state', params.state);
	return target.href;
}

/**
 * Logs the user out and redirects. A `post_logout_redirect_uri` that is not
 * exactly registered for the client is `invalid_request`, before anything is
 * ended and with no redirect. A valid `id_token_hint` (expiry ignored) ends
 * the session through `endSession`; a missing or invalid one, or a session of
 * another user, goes to `confirm`. Rejects when a hook, the store or the keys fail.
 */
export function endSessionHandler(
	ctx: EndSessionContext,
	oauth: OAuthServer,
	request: Request,
): Promise<Response> | Response {
	if (request.method !== 'GET' && request.method !== 'POST') {
		return refuse(
			REASON.methodNotAllowed,
			'use GET, POST on this endpoint',
			405,
			{ allow: 'GET, POST' },
		);
	}
	return logout(ctx, oauth, request);
}

async function logout(
	ctx: EndSessionContext,
	oauth: OAuthServer,
	request: Request,
): Promise<Response> {
	const params = await paramsOf(request);
	if (params instanceof Response) return params;
	const hint =
		params.idTokenHint === undefined
			? null
			: await readHint(oauth, params.idTokenHint);
	const clientId = clientOf(params, hint);
	const target =
		params.postLogoutRedirectUri === undefined
			? defaultRedirectUrl(oauth.issuer, ctx.hooks.defaultRedirect)
			: await registeredRedirect(
					oauth,
					params,
					clientId,
					params.postLogoutRedirectUri,
				);
	if (target instanceof Response) return target;
	const issuer = oauth.issuer;
	const confirm = (reason: OidcConfirmReason) =>
		ctx.hooks.confirm({
			request,
			issuer,
			reason,
			subject: hint?.subject ?? null,
			clientId,
			redirectTo: target,
			...(params.logoutHint === undefined
				? {}
				: { logoutHint: params.logoutHint }),
			...(params.uiLocales === undefined
				? {}
				: { uiLocales: params.uiLocales }),
		});
	if (hint === null) {
		return confirm(
			params.idTokenHint === undefined ? 'missingHint' : 'invalidHint',
		);
	}
	if (clientId === null) {
		const several = params.clientId === undefined && hint.audiences.length > 1;
		return confirm(several ? 'ambiguousClient' : 'invalidHint');
	}
	const ended = await ctx.hooks.endSession({
		request,
		issuer,
		subject: hint.subject,
		clientId,
		...(hint.sid === undefined ? {} : { sid: hint.sid }),
	});
	return ended === 'ended' ? redirect(target) : confirm('otherUser');
}
