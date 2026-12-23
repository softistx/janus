/**
 * `OAuthError`: a refusal the protocol names — RFC 6749 §4.1.2.1 and §5.2,
 * RFC 8707 for `invalid_target`, RFC 7591 §3.2.2 for
 * `invalid_redirect_uri` and `invalid_client_metadata`, RFC 8628 §3.5 for
 * `authorization_pending`, `slow_down` and `expired_token`, RFC 9126 §4 for
 * `invalid_request_uri`, RFC 9449 §12 for `invalid_dpop_proof` and
 * `use_dpop_nonce`, RFC 9396 §5 for `invalid_authorization_details`,
 * OpenID Connect Core Error Code `unmet_authentication_requirements` 1.0.
 */

/** The error codes this server answers. */
export type OAuthErrorCode =
	| 'invalid_request'
	| 'invalid_client'
	| 'invalid_grant'
	| 'invalid_scope'
	| 'invalid_target'
	| 'unsupported_grant_type'
	| 'unsupported_response_type'
	| 'invalid_redirect_uri'
	| 'invalid_client_metadata'
	| 'access_denied'
	| 'temporarily_unavailable'
	| 'authorization_pending'
	| 'slow_down'
	| 'expired_token'
	| 'unauthorized_client'
	| 'invalid_request_uri'
	| 'invalid_dpop_proof'
	| 'use_dpop_nonce'
	| 'invalid_authorization_details'
	| 'unmet_authentication_requirements';

export interface OAuthErrorOptions {
	/**
	 * Where to send the user agent with `error`, `error_description`, `state`
	 * and `iss`. Set only once the client and its redirect URI are trusted;
	 * without it the application shows the error itself and never redirects.
	 */
	readonly redirectTo?: string;
	/** What went wrong underneath, for your logs: not part of the answer. */
	readonly cause?: unknown;
}

/**
 * A refusal with the `error` code the protocol names. **`redirectTo` is set
 * only when the redirect URI was checked**: redirecting an error to an
 * unchecked URI would make the server an open redirector.
 *
 * ```ts
 * try {
 *   const prepared = await oauth.authorize(url.searchParams);
 * } catch (error) {
 *   if (error instanceof OAuthError && error.redirectTo)
 *     return Response.redirect(error.redirectTo, 302);
 *   throw error;
 * }
 * ```
 */
export class OAuthError extends Error {
	override readonly name = 'OAuthError';
	readonly code: OAuthErrorCode;
	/**
	 * The HTTP status a token endpoint answers: 400, 401 for `invalid_client`,
	 * or 503 for `temporarily_unavailable`.
	 */
	readonly status: 400 | 401 | 503;
	readonly redirectTo: string | undefined;

	constructor(
		code: OAuthErrorCode,
		description: string,
		options: OAuthErrorOptions = {},
	) {
		super(
			description,
			options.cause === undefined ? undefined : { cause: options.cause },
		);
		this.code = code;
		this.status =
			code === 'invalid_client'
				? 401
				: code === 'temporarily_unavailable'
					? 503
					: 400;
		this.redirectTo = options.redirectTo;
	}

	/** The JSON body of a token endpoint's error answer (RFC 6749 §5.2). */
	toJSON(): { error: OAuthErrorCode; error_description: string } {
		return { error: this.code, error_description: this.message };
	}
}

/**
 * The key store holds no `current` signing key, so a JWT access token cannot
 * be signed: an `OAuthError` of code `temporarily_unavailable` (RFC 6749
 * §4.1.2.1), answered `503` by the token endpoint. The grant is not spent, so
 * the client may retry once `rotateSigningKeys` has run. Test it with
 * `instanceof NoSigningKeyError`.
 */
export class NoSigningKeyError extends OAuthError {
	constructor(message: string, options: OAuthErrorOptions = {}) {
		super('temporarily_unavailable', message, options);
	}
}

/**
 * `use_dpop_nonce` (RFC 9449 §8): the proof lacks the server's current nonce.
 * The endpoint answers it with a `DPoP-Nonce` header holding `nonce`, and the
 * client retries with a new proof that carries it.
 */
export class UseDPoPNonceError extends OAuthError {
	/** The nonce to send in the `DPoP-Nonce` header. */
	readonly nonce: string;

	constructor(message: string, nonce: string) {
		super('use_dpop_nonce', message);
		this.nonce = nonce;
	}
}

/** An `OAuthError` factory by code: `fail('invalid_grant')('why')`. */
export const fail =
	(code: OAuthErrorCode) =>
	(description: string): OAuthError =>
		new OAuthError(code, description);

/** The type of `fail`: what `checkTarget` and the parameter readers take to build their refusals. */
export type Fail = typeof fail;
