import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import { refreshOf, refused, tokenRequest } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import {
	dpopClock,
	dpopOf,
	dpopSetup,
	holder,
	tokenUrl,
} from './endpoint-proof.fixtures';

describe('token endpoint DPoP: code exchange', () => {
	it('binds the tokens to the proof key: token_type DPoP and the record jkt', async () => {
		const env = await dpopSetup();
		const code = await env.newCode();
		const proof = await env.key.sign();
		const answer = await env.oauth.exchange(
			tokenRequest(code),
			null,
			dpopOf(proof),
		);
		expect(answer.token_type).toBe('DPoP');
		const record = await env.store.findAccessToken(
			hashOAuthSecret(answer.access_token),
		);
		expect(record?.jkt).toBe(env.key.jkt);
		// a public client's refresh token is held by the same key
		const refresh = await env.store.findRefreshToken(
			hashOAuthSecret(refreshOf(answer)),
		);
		expect(refresh?.jkt).toBe(env.key.jkt);
	});

	it('answers a plain Bearer token without a proof, as before', async () => {
		const env = await dpopSetup();
		const answer = await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
			dpopOf(null),
		);
		expect(answer.token_type).toBe('Bearer');
		const record = await env.store.findAccessToken(
			hashOAuthSecret(answer.access_token),
		);
		expect(record).not.toHaveProperty('jkt');
	});

	it('ignores a proof when dpop is unset on the server', async () => {
		const env = await dpopSetup({}, null);
		const proof = await env.key.sign();
		const answer = await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
			dpopOf(proof),
		);
		expect(answer.token_type).toBe('Bearer');
	});

	it('refuses a replayed proof, and a wrong htm or htu', async () => {
		const env = await dpopSetup();
		const proof = await env.key.sign();
		await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
			dpopOf(proof),
		);
		const code = await env.newCode();
		for (const bad of [
			proof,
			await env.key.sign({ htm: 'GET' }),
			await env.key.sign({ htu: `${tokenUrl}/other` }),
		]) {
			expect(
				await refused(
					env.oauth.exchange(tokenRequest(code), null, dpopOf(bad)),
				),
			).toMatchObject({ code: 'invalid_dpop_proof' });
		}
		// the code was never consumed by the refused proofs
		const ok = await env.oauth.exchange(
			tokenRequest(code),
			null,
			dpopOf(await env.key.sign()),
		);
		expect(ok.token_type).toBe('DPoP');
	});

	it('refuses an ath in a token request proof, and a comma-joined header', async () => {
		const env = await dpopSetup();
		const code = await env.newCode();
		const a = await env.key.sign({ ath: 'x' });
		const b = `${await env.key.sign()}, ${await env.key.sign()}`;
		for (const bad of [a, b]) {
			expect(
				await refused(
					env.oauth.exchange(tokenRequest(code), null, dpopOf(bad)),
				),
			).toMatchObject({ code: 'invalid_dpop_proof' });
		}
	});

	it('puts cnf.jkt in a JWT access token', async () => {
		const { jwtSetup } = await import('../../jwt/jwt.fixtures');
		const { clock, replay } = dpopClock();
		const env = await jwtSetup({ clock, dpop: { replay } });
		const key = await holder(env.clock.now());
		const { requestId } = await env.oauth.authorize(
			(await import('../../../test/flow')).query(),
		);
		const { redirectTo } = await env.oauth.approve(env.user, requestId);
		const code = new URL(redirectTo).searchParams.get('code') as string;
		const answer = await env.oauth.exchange(
			tokenRequest(code),
			null,
			dpopOf(await key.sign()),
		);
		expect(answer.token_type).toBe('DPoP');
		expect(decodeJwt(answer.access_token)['cnf']).toEqual({ jkt: key.jkt });
	});
});
