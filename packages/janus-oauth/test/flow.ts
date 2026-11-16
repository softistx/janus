/**
 * The flow specs' shared setup: a real `janus()` with one user, the memory
 * store, a clock the spec drives, one client and one protected resource.
 * Specs only — no case lives here.
 */

import {
	createMemoryStores,
	fixedClock,
	janus,
	scryptHasher,
} from '@softistx/janus';
import { z } from 'zod';
import { hashOAuthSecret } from '../src/secrets';
import { createOAuthServer } from '../src/server/create';
import type { OAuthServerOptions } from '../src/server/options';
import { s256Challenge } from '../src/server/pkce';
import { createMemoryOAuthStore } from '../src/store/memory';

export const issuer = 'https://id.example.test';
export const resource = 'https://api.example.test/mcp';
export const otherResource = 'https://api.example.test/other';
export const redirectUri = 'https://client.example.test/callback';
export const clientId = 'client-1';
export const confidentialId = 'confidential-1';
export const confidentialSecret = 's3cret/with+odd:chars';
export const verifier = 'v'.repeat(64);
export const challenge = s256Challenge(verifier);

export function setup(overrides: Partial<OAuthServerOptions> = {}) {
	const clock = fixedClock(Date.UTC(2026, 10, 3));
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher({ cost: 10 }),
		clock,
	});
	const store = createMemoryOAuthStore();
	const oauth = createOAuthServer({
		auth,
		store,
		issuer,
		resources: {
			[resource]: { scopes: ['read', 'write'] },
			[otherResource]: { scopes: ['read'] },
		},
		clock,
		...overrides,
	});
	const ready = Promise.all([
		store.upsertClient({
			id: clientId,
			name: 'Example client',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: clock.now(),
			expiresAt: null,
		}),
		store.upsertClient({
			id: confidentialId,
			name: 'Confidential client',
			redirectUris: [redirectUri],
			source: 'registered',
			createdAt: clock.now(),
			expiresAt: null,
			tokenEndpointAuthMethod: 'client_secret_basic',
			secretHash: hashOAuthSecret(confidentialSecret),
		}),
	]).then(() => undefined);
	return { auth, store, oauth, clock, ready };
}

/** An `Authorization: Basic` value (RFC 6749 §2.3.1: each part form-urlencoded first). */
export function basic(
	id: string = confidentialId,
	secret: string = confidentialSecret,
): string {
	const part = (value: string) =>
		encodeURIComponent(value).replaceAll('%20', '+');
	return `Basic ${btoa(`${part(id)}:${part(secret)}`)}`;
}

/** An `/authorize` query that is valid; override or drop (`undefined`) a parameter. */
export function query(
	overrides: Readonly<Record<string, string | undefined>> = {},
): Record<string, string | undefined> {
	return {
		response_type: 'code',
		client_id: clientId,
		redirect_uri: redirectUri,
		resource,
		scope: 'read write',
		state: 'xyz',
		code_challenge: challenge,
		code_challenge_method: 'S256',
		...overrides,
	};
}

/** The token request that goes with `query()`. */
export function tokenRequest(
	code: string,
	overrides: Readonly<Record<string, string | undefined>> = {},
): Record<string, string | undefined> {
	return {
		grant_type: 'authorization_code',
		code,
		redirect_uri: redirectUri,
		client_id: clientId,
		resource,
		code_verifier: verifier,
		...overrides,
	};
}

/** The `code` a redirect carries. */
export function codeOf(redirectTo: string): string {
	const code = new URL(redirectTo).searchParams.get('code');
	if (code === null) throw new Error(`no code in ${redirectTo}`);
	return code;
}

/** The fixed user the specs sign in. */
export const ada = { email: 'ada@example.test', name: 'Ada Lovelace' };

/** A request carrying `token` as a bearer credential. */
export function bearer(token: string): Request {
	return new Request('https://api.example.test/mcp', {
		headers: { authorization: `Bearer ${token}` },
	});
}

/** Rejection of a promise, for `expect(...).toMatchObject`. */
export async function refused(promise: Promise<unknown>): Promise<unknown> {
	try {
		await promise;
	} catch (error) {
		return error;
	}
	throw new Error('expected a rejection');
}

/** A token response whose refresh token is known to be there: narrows `refresh_token?` for specs. */
export function withRefresh<T extends { readonly refresh_token?: string }>(
	answer: T,
): T & { readonly refresh_token: string } {
	if (answer.refresh_token === undefined) {
		throw new Error('expected a refresh_token in the answer');
	}
	return { ...answer, refresh_token: answer.refresh_token };
}

/** The refresh token of an answer that must carry one. */
export function refreshOf(answer: { readonly refresh_token?: string }): string {
	return withRefresh(answer).refresh_token;
}
