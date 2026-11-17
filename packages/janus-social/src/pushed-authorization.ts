/**
 * Pushed authorization requests (RFC 9126): the parameters go to the server's
 * endpoint, authenticated like the token request, and the visitor is sent
 * with only `client_id` and the `request_uri` it answered.
 */

import * as oauth from 'oauth4webapi';
import { clientOf } from './code-exchange';
import { inStep, providerError } from './failure';
import type { transport } from './transport';

const STEP = 'the pushed authorization request';

/** Whether this authorization request is pushed, or throws when it must be and cannot. */
export function shouldPush(
	server: oauth.AuthorizationServer,
	mode: 'auto' | 'always',
): boolean {
	const endpoint = server.pushed_authorization_request_endpoint;
	const required = server.require_pushed_authorization_requests === true;
	if (mode === 'auto' && !required) return false;
	if (endpoint === undefined) throw providerError(STEP, 'refused');
	return true;
}

/** What a push needs beside the parameters. */
export interface PushSetup {
	readonly server: oauth.AuthorizationServer;
	readonly clientId: string;
	readonly auth: oauth.ClientAuth;
	readonly http: ReturnType<typeof transport>;
}

/**
 * Pushes `url`'s query and returns the URL the visitor is sent to. Every
 * failure leaves as `PROVIDER_ERROR` at the step "the pushed authorization
 * request", never carrying a parameter.
 */
export function push(
	setup: PushSetup,
	url: URL,
	endpoint: string,
): Promise<URL> {
	const client = clientOf(setup.clientId);
	const own = new URL(endpoint).searchParams;
	const parameters = new URLSearchParams();
	for (const [key, value] of url.searchParams) {
		if (!own.has(key) || own.get(key) !== value) parameters.append(key, value);
	}
	return inStep(STEP, async () => {
		const answer = await oauth.pushedAuthorizationRequest(
			setup.server,
			client,
			setup.auth,
			parameters,
			setup.http,
		);
		const { request_uri } = await oauth.processPushedAuthorizationResponse(
			setup.server,
			client,
			answer,
		);
		// RFC 6749 3.1: the endpoint's own query is kept.
		const sent = new URL(endpoint);
		// Only the query response mode is read back: the flow cookie is SameSite=Lax.
		sent.searchParams.delete('response_mode');
		sent.searchParams.set('client_id', setup.clientId);
		sent.searchParams.set('request_uri', request_uri);
		return sent;
	});
}
