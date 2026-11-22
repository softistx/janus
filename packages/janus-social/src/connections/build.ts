/** The frozen record `checkConnection` answers, built from validated fields only. */

import { isObject } from './check';
import type { EmailTrust, OidcConnection } from './types';

export const CLIENT_KEYS = [
	'id',
	'secret',
	'authentication',
	'idTokenSignedResponseAlg',
];
export const CLAIM_KEYS = [
	'email',
	'emailVerified',
	'name',
	'picture',
] as const;

/** The validated fields only, in fresh objects: the caller's input is never frozen. */
export function build(
	record: Record<string, unknown>,
	scopes: readonly string[],
	domains: readonly string[],
	emailTrust: EmailTrust,
	hostedDomain?: string,
): OidcConnection {
	const client = record['client'] as Record<string, unknown>;
	const claims = record['claims'] as Record<string, unknown> | undefined;
	const stepUp = record['stepUp'] as Record<string, unknown> | undefined;
	const dpop = record['dpop'];
	const out: Record<string, unknown> = {
		id: record['id'],
		issuer: record['issuer'],
		client: pick(client, CLIENT_KEYS),
		scopes: [...scopes],
		domains: [...domains],
		emailTrust,
	};
	if (record['revision'] !== undefined) out['revision'] = record['revision'];
	if (claims !== undefined) out['claims'] = pick(claims, CLAIM_KEYS);
	if (stepUp !== undefined) {
		const copy = pick(stepUp, ['acrValues', 'maxAge']);
		if (Array.isArray(copy['acrValues'])) {
			copy['acrValues'] = [...(copy['acrValues'] as unknown[])];
		}
		out['stepUp'] = copy;
	}
	if (record['requireIssParameter'] !== undefined) {
		out['requireIssParameter'] = record['requireIssParameter'];
	}
	if (record['userinfo'] !== undefined) out['userinfo'] = record['userinfo'];
	if (hostedDomain !== undefined) out['hostedDomain'] = hostedDomain;
	if (record['pushedAuthorization'] !== undefined) {
		out['pushedAuthorization'] = record['pushedAuthorization'];
	}
	if (dpop !== undefined) {
		out['dpop'] = isObject(dpop) ? { ...dpop } : dpop;
	}
	return freeze(out as unknown as OidcConnection);
}

function pick(
	source: Record<string, unknown>,
	keys: readonly string[],
): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const key of keys) {
		if (source[key] !== undefined) out[key] = source[key];
	}
	return out;
}

function freeze<T>(value: T): T {
	if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
		Object.freeze(value);
		for (const inner of Object.values(value)) freeze(inner);
	}
	return value;
}
