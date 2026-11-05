import { createHash, randomBytes } from 'node:crypto';

/**
 * What a store holds instead of a secret: `sha256`, hex. A code or a token
 * carries 256 bits of randomness, so a fast hash is enough, as for
 * `@softistx/janus`'s sessions and API keys.
 */
export function hashOAuthSecret(secret: string): string {
	return createHash('sha256').update(secret).digest('hex');
}

/** 32 random bytes as base64url: a code or a token, shown once and then kept nowhere. */
export function mintOAuthSecret(): string {
	return randomBytes(32).toString('base64url');
}
