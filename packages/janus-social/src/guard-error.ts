/** The one error the guarded transport throws. */

/** Why the guard refused; also the `code` the failure mapping keeps. */
export type GuardCode =
	| 'url'
	| 'address'
	| 'dns'
	| 'redirect'
	| 'content-type'
	| 'server-error'
	| 'oversize';

/**
 * A request or an answer the guard refused. The failure mapping reports it
 * as `PROVIDER_ERROR`: reason `unreachable` for `dns` and `server-error`, `refused` for the rest.
 * `code` is the only detail kept; the message is fixed text, never a URL, a
 * query string, an address, a header or a body.
 */
export class GuardError extends Error {
	readonly code: GuardCode;

	constructor(code: GuardCode) {
		super(`the guarded transport refused the request (${code})`);
		this.name = 'GuardError';
		this.code = code;
	}
}
