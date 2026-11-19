/**
 * The authorization-code exchange, shared by every provider: check the
 * callback against the flow's `state`, redeem the code with the PKCE
 * verifier, and have oauth4webapi validate the answer (and, for OpenID
 * Connect, the ID token's `iss`, `aud`, `exp` and `nonce`).
 *
 * **For the presets the ID token's signature is not verified** — the code goes
 * to the token endpoint over TLS, and OpenID Connect Core §3.1.3.7 lets a
 * client trust the issuer that answered. oauth4webapi does not verify it
 * either, for this flow. An upstream connection sets `idToken`
 * (`connections/id-token-steps.ts`): then the signature is verified
 * after oauth4webapi's checks and before any claim is trusted.
 */

import * as oauth from 'oauth4webapi';
import { newHandle, withNonceRetry } from './dpop';
import { inStep, providerError } from './failure';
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
	/**
	 * An upstream connection's ID token handling. Absent for the presets,
	 * which keep the unsigned-trust above. When set, all three members are
	 * required, so a connection cannot skip the signature: `verifySignature`
	 * always runs, right after oauth4webapi processed the token response and
	 * before `checkIdToken` and before any claim is trusted.
	 */
	readonly idToken?: IdTokenSteps;
}

/** The steps of a connection's ID token handling. */
export interface IdTokenSteps {
	/** What oauth4webapi is told about the client beyond its id. */
	readonly clientExtras: ClientExtras;
	/** Verifies the signature; `answer` is the response oauth4webapi processed. */
	readonly verifySignature: (
		answer: Response,
		tokens: oauth.TokenEndpointResponse,
	) => Promise<void>;
	/** Checks the claims once the signature holds. A throw refuses the exchange. */
	readonly checkIdToken: (
		tokens: oauth.TokenEndpointResponse,
		claims: oauth.IDToken,
	) => Promise<void> | void;
}

/** The client settings oauth4webapi reads from the client object. */
export interface ClientExtras {
	/** The one `alg` the ID token may carry (`id_token_signed_response_alg`). */
	readonly idTokenSignedResponseAlg?: string;
	/** Seconds of clock skew oauth4webapi allows on `exp` and `nbf` (its default is 30). */
	readonly clockTolerance?: number;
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
export function clientOf(
	clientId: string,
	extras: ClientExtras = {},
): oauth.Client {
	return {
		client_id: clientId,
		...(extras.idTokenSignedResponseAlg === undefined
			? {}
			: { id_token_signed_response_alg: extras.idTokenSignedResponseAlg }),
		...(extras.clockTolerance === undefined
			? {}
			: { [oauth.clockTolerance]: extras.clockTolerance }),
	};
}

/**
 * The exchange's key pair. A runtime without the algorithm (Ed25519 on an old
 * engine) is a wiring problem, not an unreachable provider.
 */
async function newKey(algorithm: DpopAlgorithm): Promise<oauth.DPoPHandle> {
	try {
		return await newHandle(algorithm);
	} catch (failure) {
		throw new TypeError(
			`this runtime cannot generate a "${algorithm}" DPoP key`,
			{ cause: failure },
		);
	}
}

/**
 * Redeems the callback's code. Every failure leaves as `PROVIDER_ERROR`,
 * except a runtime that cannot generate the DPoP key: a `TypeError` naming
 * the algorithm (the core wraps it as `PROVIDER_ERROR` with it as the cause).
 */
export async function redeem(
	setup: ExchangeSetup,
	flow: ExchangeFlow,
): Promise<Redeemed> {
	const client = clientOf(setup.clientId, setup.idToken?.clientExtras);
	const parameters = await inStep('the authorization response', () =>
		oauth.validateAuthResponse(setup.server, client, flow.callback, flow.state),
	);
	const algorithm = setup.dpop;
	const handle = algorithm === undefined ? undefined : await newKey(algorithm);
	const run = <T>(attempt: () => Promise<T>) =>
		handle === undefined ? attempt() : withNonceRetry(attempt);
	const tokens = await inStep('the token response', () =>
		run(async () => {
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
			const processed = await oauth.processAuthorizationCodeResponse(
				server,
				client,
				answer,
				{
					expectedNonce: setup.oidc ? flow.nonce : oauth.expectNoNonce,
					requireIdToken: setup.oidc,
				},
			);
			if (handle !== undefined && processed.token_type !== 'dpop') {
				throw providerError('the token response', 'refused');
			}
			await trusted(setup, answer, processed);
			return processed;
		}),
	);
	return { tokens, claims: oauth.getValidatedIdTokenClaims(tokens) };
}

/** Signature first, then the claims: a connection's steps, all required. */
async function trusted(
	setup: ExchangeSetup,
	answer: Response,
	tokens: oauth.TokenEndpointResponse,
): Promise<void> {
	const steps = setup.idToken;
	if (steps === undefined) return;
	await inStep('the ID token', async () => {
		await steps.verifySignature(answer, tokens);
		const claims = oauth.getValidatedIdTokenClaims(tokens);
		if (claims === undefined) throw providerError('the ID token', 'refused');
		await steps.checkIdToken(tokens, claims);
	});
}
