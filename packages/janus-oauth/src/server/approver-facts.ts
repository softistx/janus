/** What an approval records about who decided and how: shared by `approve` and `approveDevice`. */

import type { ApproveOptions, OAuthApprover } from './approve-types';
import { OAuthError } from './errors';

/** `amr` is data from the caller: an array of strings, or nothing. */
export function validAmr(
	amr: unknown,
	where: string,
): readonly string[] | undefined {
	if (amr === undefined) return undefined;
	if (!Array.isArray(amr) || amr.some((one) => typeof one !== 'string')) {
		throw new TypeError(`${where}: amr must be an array of strings`);
	}
	return amr as readonly string[];
}

/** `sid` is data from the caller: a non-empty string, or nothing. */
export function validSid(sid: unknown, where: string): string | undefined {
	if (sid === undefined) return undefined;
	if (typeof sid !== 'string' || sid === '') {
		throw new TypeError(`${where}: sid must be a non-empty string`);
	}
	return sid;
}

export interface ApproverFacts {
	readonly userId: string;
	readonly amr: readonly string[] | undefined;
	readonly acr: string | undefined;
	/** The explicit `authTime` (`null` means none), else the `authenticatedAt` of the session. */
	readonly authTime: Date | undefined;
	/** The explicit `sid`, else the id of the janus session. */
	readonly sid: string | undefined;
}

/** Validates the caller's data, then fills the defaults from the `Authenticated`. Call before the request is consumed. */
export function approverFacts(
	who: OAuthApprover,
	options: ApproveOptions,
	where: 'approve' | 'approveDevice',
): ApproverFacts {
	const amr = validAmr(options.amr, where);
	const explicitSid = validSid(options.sid, where);
	const session = 'via' in who ? who.session : undefined;
	return {
		userId: 'via' in who ? who.user.id : who.id,
		amr,
		acr: options.acr,
		authTime:
			options.authTime === undefined
				? session?.authenticatedAt
				: (options.authTime ?? undefined),
		// An empty session id is no id: never a `sid: ''`.
		sid: explicitSid ?? (session?.id === '' ? undefined : session?.id),
	};
}

/** A request that sent `max_age` must be answered with `auth_time` (OpenID Connect Core §3.1.2.1). */
export function assertAuthTimeNotUnknown(
	request: { readonly maxAge?: number },
	options: ApproveOptions,
): void {
	if (options.authTime !== null || request.maxAge === undefined) return;
	throw new OAuthError(
		'unmet_authentication_requirements',
		'the request asked for max_age, so it cannot be approved with an unknown authentication time (authTime: null)',
	);
}
