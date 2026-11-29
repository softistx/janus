/** Reading an `id_token_hint` (RP-Initiated Logout 1.0 §2): signed by this issuer's keys, expired or not. */

import type { OAuthServer } from '@softistx/janus-oauth';
import { compactVerify, createLocalJWKSet } from 'jose';

/** What a valid hint says. */
export interface IdTokenHint {
	readonly subject: string;
	readonly audiences: readonly string[];
	readonly sid?: string;
}

const isText = (value: unknown): value is string =>
	typeof value === 'string' && value !== '';

function audiencesOf(aud: unknown): readonly string[] | null {
	if (isText(aud)) return [aud];
	if (Array.isArray(aud) && aud.length > 0 && aud.every(isText)) return aud;
	return null;
}

function payloadOf(bytes: Uint8Array): Record<string, unknown> | null {
	try {
		const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));
		return typeof payload === 'object' && payload !== null
			? Object.fromEntries(Object.entries(payload))
			: null;
	} catch {
		return null;
	}
}

/**
 * The hint's subject, audiences and `sid`, or `null` when it is not an ID
 * Token this issuer signed. Only the signature, `iss`, `sub` and `aud` are
 * checked: the specification has the provider accept an expired one. The
 * server's keys are read once; a store failure rejects.
 */
export async function readHint(
	oauth: OAuthServer,
	token: string,
): Promise<IdTokenHint | null> {
	if (oauth.jwks === undefined) return null;
	const published = await oauth.jwks();
	const algorithms = [...new Set(published.keys.map((key) => key.alg))];
	let bytes: Uint8Array;
	try {
		const keys = createLocalJWKSet({
			keys: published.keys.map((key) => ({ ...key })),
		});
		bytes = (await compactVerify(token, keys, { algorithms })).payload;
	} catch {
		return null;
	}
	const claims = payloadOf(bytes);
	if (claims === null || claims['iss'] !== oauth.issuer) return null;
	const audiences = audiencesOf(claims['aud']);
	const subject = claims['sub'];
	if (audiences === null || !isText(subject)) return null;
	const sid = claims['sid'];
	return {
		subject,
		audiences,
		...(isText(sid) ? { sid } : {}),
	};
}
