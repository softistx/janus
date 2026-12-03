/** The machine-readable reasons of the end-session endpoint's refusals. */

/**
 * Why the end-session endpoint refused a request, as the `error_reason` of its
 * JSON body. The codes are stable: the `error_description` is for people and
 * may be reworded, the reason is the one to branch on.
 */
export const END_SESSION_REFUSAL_REASONS = {
	/** The method is neither GET nor POST (405, with `Allow`). */
	methodNotAllowed: 'method_not_allowed',
	/** A POST whose content type is not `application/x-www-form-urlencoded`. */
	unsupportedContentType: 'unsupported_content_type',
	/** A POST body past 16 KiB. */
	bodyTooLarge: 'body_too_large',
	/** A parameter sent more than once. */
	repeatedParameter: 'repeated_parameter',
	/** `post_logout_redirect_uri` without a client the provider can use: no `client_id` and no usable hint, an unknown client, or a metadata document that cannot be used. */
	unknownClient: 'unknown_client',
	/** `post_logout_redirect_uri` is not exactly one of the client's registered URIs. */
	redirectNotRegistered: 'redirect_not_registered',
} as const;

/** One of the {@link END_SESSION_REFUSAL_REASONS} values. */
export type EndSessionRefusalReason =
	(typeof END_SESSION_REFUSAL_REASONS)[keyof typeof END_SESSION_REFUSAL_REASONS];
