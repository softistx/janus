/** What the pushed-authorization and DPoP specs share: a fake server with settable behaviour. */

import { afterAll, beforeEach, expect } from 'bun:test';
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

/** How the fixture server behaves, reset before each case. */
export interface SecuredServer {
	metadata: Record<string, unknown>;
	/** Nonces the token endpoint demands, one per refused proof. */
	nonces: string[];
	push: Response | undefined;
}

export const pushing = {
	pushed_authorization_request_endpoint: `${ISSUER}/par`,
};

/**
 * Starts one fake for the spec file that calls it (closed after it), with a
 * fresh server before each case, and returns what the cases use.
 */
export function useSecuredFake() {
	const fake = startFake();
	afterAll(() => fake.close());
	const server: SecuredServer = { metadata: {}, nonces: [], push: undefined };

	beforeEach(() => {
		fake.offline = false;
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
	});

	const provider = (more: Partial<Parameters<typeof oidcProvider>[0]> = {}) =>
		oidcProvider({
			...credentials,
			issuer: ISSUER,
			fetch: fake.fetch,
			...more,
		});
	const callsTo = (path: string) => fake.calls.filter((c) => c.path === path);

	async function reasonOf(run: Promise<unknown>) {
		const error = await rejection(run);
		expect(error).toBeInstanceOf(SocialError);
		expect((error as SocialError).code).toBe('PROVIDER_ERROR');
		return error as SocialError;
	}

	return { fake, server, provider, callsTo, reasonOf };
}
