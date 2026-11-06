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
import { createOAuthServer } from '../src/server/create';
import type { OAuthServerOptions } from '../src/server/options';
import { s256Challenge } from '../src/server/pkce';
import { createMemoryOAuthStore } from '../src/store/memory';

export const issuer = 'https://id.example.test';
export const resource = 'https://api.example.test/mcp';
export const otherResource = 'https://api.example.test/other';
export const redirectUri = 'https://client.example.test/callback';
export const clientId = 'client-1';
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
	const ready = store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: [redirectUri],
		source: 'registered',
		createdAt: clock.now(),
		expiresAt: null,
	});
	return { auth, store, oauth, clock, ready };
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
