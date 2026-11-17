/**
 * The authorization-code exchange, shared by every provider: check the
 * callback against the flow's `state`, redeem the code with the PKCE
 * verifier, and have oauth4webapi validate the answer (and, for OpenID
 * Connect, the ID token's `iss`, `aud`, `exp` and `nonce`).
 *
 * **The ID token's signature is not verified** — the code goes to the token
 * endpoint over TLS, and OpenID Connect Core §3.1.3.7 lets a client trust the
 * issuer that answered. oauth4webapi does not verify it either, for this flow.
 */

import * as oauth from 'oauth4webapi';
import { newHandle, withNonceRetry } from './dpop';
import { inStep } from './failure';
import type { DpopAlgorithm } from './options';
import type { transport } from './transport';

/** What the exchange needs to know about the client and the server. */
export interface ExchangeSetup {
	readonly clientId: string;
	readonly auth: oauth.ClientAuth;
	readonly redirectUri: string;
	readonly http: ReturnType<typeof transport>;
	/** The server the callback and the code request are checked against. */
	readonly server: oauth.AuthorizationServer;
	/**
	 * The server the token response is validated against, when it is known
	 * only from that response (Microsoft's issuer carries the account's tenant).
	 */
	readonly serverForTokens?: (
		answer: Response,
	) => Promise<oauth.AuthorizationServer>;
	/** `true` for OpenID Connect: an ID token is required and its `nonce` checked. */
	readonly oidc: boolean;
	/** Sends a DPoP proof with the token request, signed by a key made for this exchange. */
	readonly dpop?: DpopAlgorithm;
}

/** What the callback is checked against. */
export interface ExchangeFlow {
	readonly callback: URLSearchParams;
	readonly state: string;
	readonly nonce: string;
	readonly codeVerifier: string;
}

/** The validated token response, and the ID token's claims for OpenID Connect. */
export interface Redeemed {
	readonly tokens: oauth.TokenEndpointResponse;
	readonly claims: oauth.IDToken | undefined;
}

/** The client oauth4webapi is told about, from its id. */
export function clientOf(clientId: string): oauth.Client {
	return { client_id: clientId };
}

/** Redeems the callback's code. Every failure leaves as `PROVIDER_ERROR`. */
export async function redeem(
	setup: ExchangeSetup,
	flow: ExchangeFlow,
): Promise<Redeemed> {
	const client = clientOf(setup.clientId);
	const parameters = await inStep('the authorization response', () =>
		oauth.validateAuthResponse(setup.server, client, flow.callback, flow.state),
	);
	const handle =
		setup.dpop === undefined
			? undefined
			: await inStep('the token request', () =>
					newHandle(setup.dpop as DpopAlgorithm),
				);
	const tokens = await inStep('the token response', () =>
		withNonceRetry(async () => {
			const answer = await inStep('the token request', () =>
				oauth.authorizationCodeGrantRequest(
					setup.server,
					client,
					setup.auth,
					parameters,
					setup.redirectUri,
					flow.codeVerifier,
					{ ...setup.http, ...(handle === undefined ? {} : { DPoP: handle }) },
				),
			);
			const server =
				setup.serverForTokens === undefined
					? setup.server
					: await setup.serverForTokens(answer.clone());
			return oauth.processAuthorizationCodeResponse(server, client, answer, {
				expectedNonce: setup.oidc ? flow.nonce : oauth.expectNoNonce,
				requireIdToken: setup.oidc,
			});
		}),
	);
	return { tokens, claims: oauth.getValidatedIdTokenClaims(tokens) };
}
