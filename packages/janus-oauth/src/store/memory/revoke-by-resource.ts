import type { OAuthResourceRevocation, OAuthResourceSelector } from '../types';
import type { MemoryContext } from './context';
import { spendDevices } from './spend-devices';

/** The predicate of a selector; a `TypeError` unless exactly one key holds a string. */
function resourceMatcher(selector: OAuthResourceSelector) {
	const { equals, differs } = selector ?? {};
	if (
		(equals === undefined) === (differs === undefined) ||
		typeof (equals ?? differs) !== 'string'
	) {
		throw new TypeError(
			'revokeGrantsByResource: pass exactly one of { equals } or { differs }, as a string',
		);
	}
	return (resource: string) =>
		equals !== undefined ? resource === equals : resource !== differs;
}

/** Revokes (or with `dryRun` only counts) the standing grants and tokens whose resource matches. */
export async function revokeByResource(
	state: MemoryContext,
	selector: OAuthResourceSelector,
	at: Date,
	dryRun: boolean,
): Promise<OAuthResourceRevocation> {
	const { grants, access, refresh } = state;
	const matches = resourceMatcher(selector);
	const stamp = () => new Date(at.getTime());
	const counts = { grants: 0, accessTokens: 0, refreshTokens: 0 };
	for (const grant of [...grants.values()]) {
		if (grant.revokedAt !== null || !matches(grant.resource)) continue;
		counts.grants += 1;
		if (!dryRun) grants.set(grant.id, { ...grant, revokedAt: stamp() });
	}
	for (const [hash, token] of access) {
		if (token.revokedAt !== null || !matches(token.resource)) continue;
		counts.accessTokens += 1;
		if (!dryRun) access.set(hash, { ...token, revokedAt: stamp() });
	}
	for (const [hash, token] of refresh) {
		if (token.revokedAt !== null || !matches(token.resource)) continue;
		counts.refreshTokens += 1;
		if (!dryRun) refresh.set(hash, { ...token, revokedAt: stamp() });
	}
	if (!dryRun) spendDevices(state, (device) => matches(device.resource));
	return counts;
}
