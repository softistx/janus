/** The shared rig of the `clavixProvider` specs: a Clavix server on the fake, a secret file, the provider. */

import { afterAll, beforeAll, beforeEach } from 'bun:test';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SocialError, type SocialProvider } from '@softistx/janus';
import { type Call, json, startFake } from '../test/fake-provider';
import {
	approved,
	FLOW,
	type OidcServer,
	rejection,
	serveOidc,
} from '../test/oidc-server';
import { clavixProvider } from './clavix';
import type { ClavixProviderOptions } from './options';

export const HOST = 'acme.clavix.test';
export const ISSUER = `https://${HOST}`;
export const SECRET = 'clavix-secret';

/** The payload of the DPoP proof a call carried, and its header. */
export function proofOf(call: Call | undefined): {
	header: Record<string, unknown>;
	payload: Record<string, unknown>;
} {
	const [head = '', body = ''] = (call?.headers.get('dpop') ?? '').split('.');
	const decode = (part: string) =>
		part === ''
			? {}
			: (JSON.parse(Buffer.from(part, 'base64url').toString()) as Record<
					string,
					unknown
				>);
	return { header: decode(head), payload: decode(body) };
}

/** The `code` of the `SocialError` a call rejects with; fails when it rejects with anything else. */
export async function socialCode(run: Promise<unknown>): Promise<string> {
	const error = await rejection(run);
	if (!(error instanceof SocialError)) throw error;
	return error.code;
}

/**
 * Starts the fake and registers the hooks that reset it before each spec.
 * Call it once at the top of a spec file; read `idp` and `nonces` from the
 * returned rig, never destructure them (they are replaced each spec).
 */
export function clavixRig() {
	const fake = startFake();
	const dir = mkdtempSync(join(tmpdir(), 'clavix-spec-'));
	const secretFile = join(dir, 'secret');
	let idp: OidcServer;
	const rig = {
		fake,
		dir,
		secretFile,
		get idp(): OidcServer {
			return idp;
		},
		/** The nonce the token endpoint asks the first proof to carry. */
		nonces: [] as string[],
		writeSecret(content: string, mode = 0o600): void {
			writeFileSync(secretFile, content);
			chmodSync(secretFile, mode);
		},
		provider: (more: Partial<ClavixProviderOptions> = {}) =>
			clavixProvider({
				issuer: ISSUER,
				clientId: 'clavix-client',
				clientSecretFile: secretFile,
				redirectUri: 'https://app.example.test/auth/clavix/callback',
				fetch: fake.fetch,
				...more,
			}),
		/** The provider built from options that need not type-check, to spec the wiring errors. */
		build: (more: Record<string, unknown>): SocialProvider =>
			Reflect.apply(clavixProvider, undefined, [
				{
					issuer: ISSUER,
					clientId: 'clavix-client',
					clientSecretFile: secretFile,
					redirectUri: 'https://app.example.test/auth/clavix/callback',
					fetch: fake.fetch,
					...more,
				},
			]),
		signIn: (more: Partial<ClavixProviderOptions> = {}) =>
			rig.provider(more).exchange({ callback: approved(), ...FLOW }),
		callsTo: (path: string) => fake.calls.filter((c) => c.path === path),
	};
	afterAll(() => {
		fake.close();
		rmSync(dir, { recursive: true, force: true });
	});
	beforeAll(() => rig.writeSecret(`${SECRET}\n`));
	beforeEach(() => {
		fake.calls.length = 0;
		rig.nonces = [];
		rig.writeSecret(`${SECRET}\n`);
		idp = serveOidc(fake, {
			host: HOST,
			issuer: ISSUER,
			clientId: 'clavix-client',
			algorithm: 'ES256',
			metadata: {
				// lists RS256 too, to show the provider's own list is not widened by it
				id_token_signing_alg_values_supported: ['ES256', 'RS256'],
				pushed_authorization_request_endpoint: `${ISSUER}/par`,
				require_pushed_authorization_requests: true,
			},
			beforeToken: (call) => {
				const wanted = rig.nonces[0];
				if (wanted === undefined || proofOf(call).payload['nonce'] === wanted) {
					return undefined;
				}
				return new Response(JSON.stringify({ error: 'use_dpop_nonce' }), {
					status: 400,
					headers: { 'content-type': 'application/json', 'dpop-nonce': wanted },
				});
			},
		});
		fake.on(HOST, '/par', () =>
			json({ request_uri: 'urn:par:clavix', expires_in: 60 }, 201),
		);
	});
	return rig;
}
