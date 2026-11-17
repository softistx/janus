/** What the pushed-authorization and DPoP specs share: a fake server with settable behaviour. */

import { beforeEach, expect } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { type Call, json, startFake } from '../test/fake-provider';
import { rejection, serveOidc } from '../test/oidc-server';
import { oidcProvider } from './oidc';

export const HOST = 'par.idp.test';
export const ISSUER = `https://${HOST}`;
export const credentials = {
	clientId: 'client-1',
	clientSecret: 'secret-1',
	redirectUri: 'https://app.example.test/callback',
};

export const fake = startFake();

/** How the fixture server behaves, reset before each case. */
export const server = {
	metadata: {} as Record<string, unknown>,
	/** Nonces the token endpoint demands, one per refused proof. */
	nonces: [] as string[],
	push: undefined as Response | undefined,
};

export interface ProofPart {
	typ?: string;
	alg?: string;
	jwk?: Record<string, unknown>;
	htm?: string;
	htu?: string;
	jti?: string;
	iat?: number;
	nonce?: string;
}

export function proofOf(call: Call) {
	const [head = '', body = ''] = (call.headers.get('dpop') ?? '').split('.');
	const read = (part: string) =>
		JSON.parse(Buffer.from(part, 'base64url').toString()) as ProofPart;
	return { header: read(head), payload: read(body) };
}

/**
 * Resets the fake before each case of the calling spec file. The fake itself
 * is shared by the spec files of one run and ends with the process.
 */
export function useSecuredFake() {
	beforeEach(resetSecured);
}

function resetSecured() {
	fake.calls.length = 0;
	server.metadata = {};
	server.nonces = [];
	server.push = undefined;
	serveOidc(fake, {
		host: HOST,
		issuer: ISSUER,
		clientId: 'client-1',
		get metadata() {
			return server.metadata;
		},
		beforeToken: (call) => {
			if (!call.headers.has('dpop')) return undefined;
			const seen = proofOf(call).payload.nonce;
			const wanted = server.nonces[0];
			if (wanted === undefined || seen === wanted) return undefined;
			return new Response(JSON.stringify({ error: 'use_dpop_nonce' }), {
				status: 400,
				headers: {
					'content-type': 'application/json',
					'dpop-nonce': wanted,
				},
			});
		},
	});
	fake.on(HOST, '/par', () =>
		server.push !== undefined
			? server.push.clone()
			: json({ request_uri: 'urn:par:abc', expires_in: 60 }, 201),
	);
}

export const pushing = {
	pushed_authorization_request_endpoint: `${ISSUER}/par`,
};
export const provider = (
	more: Partial<Parameters<typeof oidcProvider>[0]> = {},
) =>
	oidcProvider({ ...credentials, issuer: ISSUER, fetch: fake.fetch, ...more });
export const callsTo = (path: string) =>
	fake.calls.filter((c) => c.path === path);

export async function reasonOf(run: Promise<unknown>) {
	const error = await rejection(run);
	expect(error).toBeInstanceOf(SocialError);
	expect((error as SocialError).code).toBe('PROVIDER_ERROR');
	return error as SocialError;
}
