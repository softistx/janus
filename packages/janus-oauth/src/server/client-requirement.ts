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
	return client === null ? true : required(clientInfo(client)) === true;
}
