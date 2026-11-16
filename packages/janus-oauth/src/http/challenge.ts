/** The `WWW-Authenticate` values a resource server answers (RFC 6750 §3, RFC 9449 §7.1). */

import type { DPoPAlgorithm } from '../dpop/types';
import type { ChallengeOptions } from './protected-resource';

export interface ChallengeSettings {
	/** The resource's metadata URL, named in every challenge. */
	readonly metadataUrl: string;
	/** The scopes a challenge asks for unless the call names its own. */
	readonly scopes: readonly string[];
	/** The resolved DPoP settings; `null` when the resource does not take DPoP. */
	readonly dpop: {
		readonly algorithms: readonly DPoPAlgorithm[];
		readonly required: boolean;
	} | null;
}

/** A quoted-string value (RFC 7230 §3.2.6). */
function quoted(value: string): string {
	return `"${value.replace(/[^\x20-\x7e]/g, ' ').replace(/[\\"]/g, '\\$&')}"`;
}

function header(
	parts: readonly (readonly [string, string | undefined])[],
	scheme: 'Bearer' | 'DPoP' = 'Bearer',
): string {
	const fields = parts
		.filter(([, value]) => value !== undefined && value !== '')
		.map(([name, value]) => `${name}=${quoted(value as string)}`);
	return `${scheme} ${fields.join(', ')}`;
}

/** The `WWW-Authenticate` value of a 401. */
export function challengeValue(
	settings: ChallengeSettings,
	input: ChallengeOptions = {},
): string {
	const { metadataUrl, dpop } = settings;
	const asked = input.scopes ?? settings.scopes;
	const scheme = input.scheme ?? (dpop?.required === true ? 'DPoP' : 'Bearer');
	if (scheme === 'DPoP') {
		return header(
			[
				['error', input.error],
				['error_description', input.description],
				['algs', dpop?.algorithms.join(' ')],
				['resource_metadata', metadataUrl],
				['scope', asked.join(' ')],
			],
			'DPoP',
		);
	}
	const bearer = header([
		['error', input.error],
		['error_description', input.description],
		['resource_metadata', metadataUrl],
		['scope', asked.join(' ')],
	]);
	// RFC 9449 §7.1: a resource that takes DPoP offers both schemes.
	return dpop === null || input.error !== undefined
		? bearer
		: `${bearer}, ${header([['algs', dpop.algorithms.join(' ')]], 'DPoP')}`;
}

/** The `WWW-Authenticate` value of a 403 `insufficient_scope`. */
export function insufficientScopeValue(
	settings: ChallengeSettings,
	needed: readonly string[],
	scheme: 'Bearer' | 'DPoP',
): string {
	return header(
		[
			['error', 'insufficient_scope'],
			...(scheme === 'DPoP'
				? ([['algs', settings.dpop?.algorithms.join(' ')]] as const)
				: []),
			['scope', [...new Set(needed)].join(' ')],
			['resource_metadata', settings.metadataUrl],
		],
		scheme,
	);
}
