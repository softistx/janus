import { describe, expect, it } from 'bun:test';
import { StoreFailure } from '@softistx/janus';
import {
	codeOf,
	confidentialId,
	confidentialSecret,
	query,
	refused,
	tokenRequest,
} from '../../../test/flow';
import type { DPoPReplayCache } from '../../dpop/replay';
import { jwtSetup } from '../../jwt/jwt.fixtures';
import { UseDPoPNonceError } from '../errors';
import {
	dpopClock,
	dpopOf,
	dpopSetup,
	holder,
} from './endpoint-proof.fixtures';

describe('token endpoint DPoP: nonces', () => {
	const nonce = { secret: 'a-long-enough-secret' };

	it('asks for a nonce without spending the proof', async () => {
		const spent: string[] = [];
		const replay: DPoPReplayCache = {
			spend: async (key) => {
				spent.push(key);
				return true;
			},
		};
		const env = await dpopSetup({}, { nonce, replay });
		const error = await refused(
			env.oauth.exchange(
				tokenRequest(await env.newCode()),
				null,
				dpopOf(await env.key.sign()),
			),
		);
		expect(error).toBeInstanceOf(UseDPoPNonceError);
		expect((error as UseDPoPNonceError).nonce).toBeString();
		expect(spent).toEqual([]);
	});

	it('refuses a forged nonce', async () => {
		const env = await dpopSetup({}, { nonce });
		expect(
			await refused(
				env.oauth.exchange(
					tokenRequest(await env.newCode()),
					null,
					dpopOf(await env.key.sign({ nonce: 'forged' })),
				),
			),
		).toBeInstanceOf(UseDPoPNonceError);
	});

	it('accepts the previous window nonce, not the one before', async () => {
		const env = await dpopSetup({}, { nonce });
		const asked = (await refused(
			env.oauth.exchange(
				tokenRequest(await env.newCode()),
				null,
				dpopOf(await env.key.sign()),
			),
		)) as UseDPoPNonceError;
		const sign = () =>
			env.key.sign({
				nonce: asked.nonce,
				iat: Math.floor(env.clock.now().getTime() / 1000),
			});
		env.clock.advance(5 * 60_000);
		const ok = await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
			dpopOf(await sign()),
		);
		expect(ok.token_type).toBe('DPoP');
		env.clock.advance(5 * 60_000);
		expect(
			await refused(
				env.oauth.exchange(
					tokenRequest(await env.newCode()),
					null,
					dpopOf(await sign()),
				),
			),
		).toBeInstanceOf(UseDPoPNonceError);
	});
});

describe('token endpoint DPoP: ordering and failures', () => {
	it('a wrong client secret does not spend the proof', async () => {
		const env = await dpopSetup();
		const { requestId } = await env.oauth.authorize(
			query({ client_id: confidentialId }),
		);
		const { redirectTo } = await env.oauth.approve(env.user, requestId);
		const request = tokenRequest(codeOf(redirectTo), {
			client_id: confidentialId,
		});
		const proof = dpopOf(await env.key.sign());
		expect(
			await refused(
				env.oauth.exchange(
					request,
					{ clientId: confidentialId, clientSecret: 'wrong' },
					proof,
				),
			),
		).toMatchObject({ code: 'invalid_client' });
		const ok = await env.oauth.exchange(
			request,
			{ clientId: confidentialId, clientSecret: confidentialSecret },
			proof,
		);
		expect(ok.token_type).toBe('DPoP');
	});

	it('a replay cache outage propagates and consumes nothing', async () => {
		const { clock, replay: inner } = dpopClock();
		let down = true;
		const replay: DPoPReplayCache = {
			spend: (key, expiresAt) => {
				if (down) return Promise.reject(new StoreFailure('replay is down'));
				return inner.spend(key, expiresAt);
			},
		};
		const env = await dpopSetup({ clock }, { replay });
		const code = await env.newCode();
		expect(
			await refused(
				env.oauth.exchange(
					tokenRequest(code),
					null,
					dpopOf(await env.key.sign()),
				),
			),
		).toBeInstanceOf(StoreFailure);
		down = false;
		const ok = await env.oauth.exchange(
			tokenRequest(code),
			null,
			dpopOf(await env.key.sign()),
		);
		expect(ok.token_type).toBe('DPoP');
	});

	it('an empty DPoP header is invalid_dpop_proof', async () => {
		const env = await dpopSetup();
		expect(
			await refused(
				env.oauth.exchange(tokenRequest(await env.newCode()), null, dpopOf('')),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});

	it('keeps a proof spent until the last instant it verifies', async () => {
		const env = await dpopSetup();
		const proof = await env.key.sign();
		await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
			dpopOf(proof),
		);
		const code = await env.newCode();
		// 60 s lifetime + 5 s skew: the last second it still verifies
		env.clock.advance(65_000);
		const error = (await refused(
			env.oauth.exchange(tokenRequest(code), null, dpopOf(proof)),
		)) as Error;
		expect(error.message).toBe('the proof was already used');
	});

	it('refuses a cnf claim from the accessTokens.claims hook', async () => {
		const { clock, replay } = dpopClock();
		const env = await jwtSetup({ clock, dpop: { replay } }, 'ES256', () => ({
			cnf: { jkt: 'other' },
		}));
		const key = await holder(env.clock.now());
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo } = await env.oauth.approve(env.user, requestId);
		const error = await refused(
			env.oauth.exchange(
				tokenRequest(codeOf(redirectTo)),
				null,
				dpopOf(await key.sign()),
			),
		);
		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toContain("reserved claim 'cnf'");
	});
});
