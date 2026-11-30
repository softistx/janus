/** A server-wide requirement (PAR, DPoP) that is a flag or a per-client predicate. */

import type { OAuthClientRecord } from '../store/types';
import { clientInfo, type OAuthClientInfo } from './client-auth';

/** `true` for every client, `false` for none, or a function of the client (`true` requires, `false` exempts). */
export type OAuthClientRequirement =
	| boolean
	| ((client: OAuthClientInfo) => boolean);

/**
 * Whether the server-wide `required` applies to `client`. A predicate runs
 * only for a client the store knows; for an unknown one (`null`) the
 * requirement stands, so a refusal never depends on guessing a client.
 */
export function requiredFor(
	required: OAuthClientRequirement,
	client: OAuthClientRecord | null,
): boolean {
	if (typeof required !== 'function') return required;
	if (client === null) return true;
	// A throwing predicate propagates: the request fails closed, never open.
	const answer: unknown = required(clientInfo(client));
	if (typeof answer !== 'boolean') {
		throw new TypeError(
			'createOAuthServer: a required function must answer a boolean, synchronously',
		);
	}
	return answer;
}

/** Wiring check: `required` is unset, a boolean or a function; a `TypeError` naming `option` otherwise. */
export function checkRequirement(
	required: unknown,
	option: string,
): OAuthClientRequirement {
	if (required === undefined) return false;
	if (typeof required !== 'boolean' && typeof required !== 'function') {
		throw new TypeError(
			`createOAuthServer: ${option} must be a boolean or a function of the client`,
		);
	}
	return required as OAuthClientRequirement;
}
