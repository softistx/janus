import { describe, expect, it } from 'bun:test';
import { clientId, refused, tokenRequest } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { UseDPoPNonceError } from '../errors';
import { pushBody } from '../par.fixtures';
import { dpopSetup, holder } from './at-token.fixtures';
import type { DPoPRequest } from './endpoint-proof';

const parUrl = 'https://id.example.test/par';
const PREFIX = 'urn:ietf:params:oauth:request_uri:';
const par = { pushedAuthorizationRequests: {} };

const parOf = (proof: string | null): DPoPRequest => ({
	proof,
	method: 'POST',
	url: parUrl,
});

describe('/par DPoP (RFC 9449 §10.1)', () => {
	it('binds the pushed request to the proof key, and keeps it through request_uri', async () => {
		const env = await dpopSetup(par);
		const proof = await env.key.sign({ htu: parUrl });
		const pushed = await env.oauth.pushAuthorizationRequest(
			pushBody(),
			null,
			parOf(proof),
		);
		const record = await env.store.findAuthorizationRequest(
			`par:${hashOAuthSecret(pushed.requestUri.slice(PREFIX.length))}`,
		);
		expect(record).toMatchObject({ dpopJkt: env.key.jkt });
		// a redeemed request_uri ignores dpop_jkt in the query and keeps the pushed one
		const other = await holder(env.clock.now());
		const { requestId } = await env.oauth.authorize({
			client_id: clientId,
			request_uri: pushed.requestUri,
			dpop_jkt: other.jkt,
		});
		const pending = await env.store.findAuthorizationRequest(requestId);
		expect(pending).toMatchObject({ dpopJkt: env.key.jkt });
		const { redirectTo } = await env.oauth.approve(env.user, requestId);
		const code = new URL(redirectTo).searchParams.get('code') ?? '';
		expect(
			await refused(
				env.oauth.exchange(tokenRequest(code), null, {
					proof: await other.sign(),
					method: 'POST',
					url: 'https://id.example.test/token',
				}),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});

	it('accepts a dpop_jkt alone and stores it', async () => {
		const env = await dpopSetup(par);
		const pushed = await env.oauth.pushAuthorizationRequest(
			pushBody({ dpop_jkt: env.key.jkt }),
		);
		const record = await env.store.findAuthorizationRequest(
			`par:${hashOAuthSecret(pushed.requestUri.slice(PREFIX.length))}`,
		);
		expect(record).toMatchObject({ dpopJkt: env.key.jkt });
	});

	it('accepts a proof and a dpop_jkt that agree, refuses ones that differ', async () => {
		const env = await dpopSetup(par);
		const proof = await env.key.sign({ htu: parUrl });
		await env.oauth.pushAuthorizationRequest(
			pushBody({ dpop_jkt: env.key.jkt }),
			null,
			parOf(proof),
		);
		const other = await holder(env.clock.now());
		expect(
			await refused(
				env.oauth.pushAuthorizationRequest(
					pushBody({ dpop_jkt: other.jkt }),
					null,
					parOf(await env.key.sign({ htu: parUrl })),
				),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});

	it('refuses a replayed proof, several headers and a wrong URL', async () => {
		const env = await dpopSetup(par);
		const proof = await env.key.sign({ htu: parUrl });
		await env.oauth.pushAuthorizationRequest(pushBody(), null, parOf(proof));
		for (const bad of [proof, `${proof},${proof}`, await env.key.sign()]) {
			expect(
				await refused(
					env.oauth.pushAuthorizationRequest(pushBody(), null, parOf(bad)),
				),
			).toMatchObject({ code: 'invalid_dpop_proof' });
		}
	});

	it('asks for a nonce, then takes it', async () => {
		const env = await dpopSetup(par, {
			nonce: { secret: 'a-long-enough-secret' },
		});
		const asked = await refused(
			env.oauth.pushAuthorizationRequest(
				pushBody(),
				null,
				parOf(await env.key.sign({ htu: parUrl })),
			),
		);
		expect(asked).toBeInstanceOf(UseDPoPNonceError);
		const pushed = await env.oauth.pushAuthorizationRequest(
			pushBody(),
			null,
			parOf(
				await env.key.sign({
					htu: parUrl,
					nonce: (asked as UseDPoPNonceError).nonce,
				}),
			),
		);
		expect(pushed.requestUri).toContain(PREFIX);
	});

	it('ignores the proof and dpop_jkt when dpop is unset', async () => {
		const env = await dpopSetup(par, null);
		const pushed = await env.oauth.pushAuthorizationRequest(
			pushBody({ dpop_jkt: 'junk' }),
			null,
			parOf(await env.key.sign({ htu: parUrl })),
		);
		const record = await env.store.findAuthorizationRequest(
			`par:${hashOAuthSecret(pushed.requestUri.slice(PREFIX.length))}`,
		);
		expect(record).not.toHaveProperty('dpopJkt');
	});
});
