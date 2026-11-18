/** The one error the guarded transport throws. */

/** Why the guard refused; also the `code` the failure mapping keeps. */
export type GuardCode =
	| 'url'
	| 'address'
	| 'dns'
	| 'redirect'
	| 'content-type'
	| 'oversize';

/**
 * A request or an answer the guard refused. **A `TypeError` on purpose**: the
 * failure mapping of this package reads a `TypeError` as "no usable answer",
 * so the step fails as `PROVIDER_ERROR` with reason `unreachable`, as a
 * network error does. `code` is the only detail kept; the message is fixed
 * text, never a URL, a query string, an address, a header or a body.
 */
export class GuardError extends TypeError {
	readonly code: GuardCode;

	constructor(code: GuardCode) {
		super(`the guarded transport refused the request (${code})`);
		this.name = 'GuardError';
		this.code = code;
	}
}
