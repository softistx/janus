/** What an approval records about who decided and how: shared by `approve` and `approveDevice`. */

import type { ApproveOptions, OAuthApprover } from './decide';

/** `amr` is data from the caller: an array of strings, or nothing. */
export function validAmr(amr: unknown): readonly string[] | undefined {
	if (amr === undefined) return undefined;
	if (!Array.isArray(amr) || amr.some((one) => typeof one !== 'string')) {
		throw new TypeError('approve: amr must be an array of strings');
	}
	return amr as readonly string[];
}

/** `sid` is data from the caller: a non-empty string, or nothing. */
export function validSid(sid: unknown): string | undefined {
	if (sid === undefined) return undefined;
	if (typeof sid !== 'string' || sid === '') {
		throw new TypeError('approve: sid must be a non-empty string');
	}
	return sid;
}

export interface ApproverFacts {
	readonly userId: string;
	readonly amr: readonly string[] | undefined;
	readonly acr: string | undefined;
	/** The explicit `authTime`, else the `authenticatedAt` of the session. */
	readonly authTime: Date | undefined;
	/** The explicit `sid`, else the id of the janus session. */
	readonly sid: string | undefined;
}

/** Validates the caller's data, then fills the defaults from the `Authenticated`. Call before the request is consumed. */
export function approverFacts(
	who: OAuthApprover,
	options: ApproveOptions,
): ApproverFacts {
	const amr = validAmr(options.amr);
	const explicitSid = validSid(options.sid);
	const session = 'via' in who ? who.session : undefined;
	return {
		userId: 'via' in who ? who.user.id : who.id,
		amr,
		acr: options.acr,
		authTime: options.authTime ?? session?.authenticatedAt,
		sid: explicitSid ?? session?.id,
	};
}
