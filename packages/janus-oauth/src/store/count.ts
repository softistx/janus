import type { OAuthClientCountOptions, OAuthClientSource } from './types';

const SOURCES: readonly string[] = [
	'registered',
	'metadata',
] satisfies readonly OAuthClientSource[];

/**
 * The source `countClients` filters on: `options.source`, or `undefined` for
 * every client. Throws a `TypeError` for a source that is neither
 * `'registered'` nor `'metadata'`, which would otherwise count as zero.
 * Shared by the stores so every implementation refuses the same values.
 */
export function oauthClientCountSource(
	options?: OAuthClientCountOptions,
): OAuthClientSource | undefined {
	const source: unknown = options?.source;
	if (source === undefined) return undefined;
	if (typeof source !== 'string' || !SOURCES.includes(source)) {
		throw new TypeError("source must be 'registered' or 'metadata'");
	}
	return source as OAuthClientSource;
}
