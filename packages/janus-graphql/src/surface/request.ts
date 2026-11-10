/** The request of a resolver's context, shared by the passkey, social and second-factor modules. */

/**
 * The request: the session and device cookies are HTTP, so a context with none
 * is a wiring mistake. `name` is the caller's, e.g. `socialResolvers`, for the
 * error message.
 */
export function requestOf(
	ctx: { readonly request?: Request } | undefined,
	name: string,
): Request {
	if (ctx?.request === undefined) {
		throw new TypeError(
			`${name}(): the GraphQL context has no request — build the context from an HTTP request (Yoga does)`,
		);
	}
	return ctx.request;
}
