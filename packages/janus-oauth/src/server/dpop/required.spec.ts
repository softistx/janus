import { describe, expect, it } from 'bun:test';
import {
	clientId,
	confidentialId,
	confidentialSecret,
	refreshOf,
	refused,
	tokenRequest,
} from '../../../test/flow';
import { dpopOf, dpopSetup } from './endpoint-proof.fixtures';

const refresh = (token: string) => ({
	grant_type: 'refresh_token',
	refresh_token: token,
	client_id: clientId,
});

async function flagged(flag: boolean | undefined) {
	const env = await dpopSetup();
	const client = await env.store.findClient(clientId);
	if (client === null) throw new Error('the spec client is missing');
	await env.store.upsertClient({
		...client,
		...(flag === undefined ? {} : { dpopBoundAccessTokens: flag }),
	});
	return env;
}

describe('token endpoint DPoP: requirement', () => {
	describe('server dpop.required', () => {
		const required = { required: true };

		it('refuses a code exchange without a proof, and keeps the code', async () => {
			const env = await dpopSetup({}, required);
			const code = await env.newCode();
			expect(
				await refused(env.oauth.exchange(tokenRequest(code), null)),
			).toMatchObject({ code: 'invalid_dpop_proof' });
			const answer = await env.oauth.exchange(
				tokenRequest(code),
				null,
				dpopOf(await env.key.sign()),
			);
			expect(answer.token_type).toBe('DPoP');
		});

		it('refuses a refresh without a proof, and rotates nothing', async () => {
			const env = await dpopSetup({}, required);
			const first = await env.oauth.exchange(
				tokenRequest(await env.newCode()),
				null,
				dpopOf(await env.key.sign()),
			);
			expect(
				await refused(env.oauth.exchange(refresh(refreshOf(first)), null)),
			).toMatchObject({ code: 'invalid_dpop_proof' });
			const next = await env.oauth.exchange(
				refresh(refreshOf(first)),
				null,
				dpopOf(await env.key.sign()),
			);
			expect(next.token_type).toBe('DPoP');
		});

		it('refuses a confidential client without a proof too', async () => {
			const env = await dpopSetup({}, required);
			const credentials = {
				clientId: confidentialId,
				clientSecret: confidentialSecret,
			};
			const code = await env.newCode({ client_id: confidentialId });
			const params = tokenRequest(code, { client_id: confidentialId });
			expect(
				await refused(env.oauth.exchange(params, credentials)),
			).toMatchObject({ code: 'invalid_dpop_proof' });
		});
	});

	describe('client dpopBoundAccessTokens', () => {
		it('refuses a code exchange without a proof on a server that does not require it', async () => {
			const env = await flagged(true);
			expect(env.oauth.dpop).toMatchObject({ required: false });
			const code = await env.newCode();
			expect(
				await refused(env.oauth.exchange(tokenRequest(code), null)),
			).toMatchObject({ code: 'invalid_dpop_proof' });
			const answer = await env.oauth.exchange(
				tokenRequest(code),
				null,
				dpopOf(await env.key.sign()),
			);
			expect(answer.token_type).toBe('DPoP');
		});

		it('refuses a refresh without a proof', async () => {
			const env = await flagged(true);
			const first = await env.oauth.exchange(
				tokenRequest(await env.newCode()),
				null,
				dpopOf(await env.key.sign()),
			);
			expect(
				await refused(env.oauth.exchange(refresh(refreshOf(first)), null)),
			).toMatchObject({ code: 'invalid_dpop_proof' });
		});

		for (const flag of [false, undefined]) {
			it(`${String(flag)} leaves Bearer allowed`, async () => {
				const env = await flagged(flag);
				const answer = await env.oauth.exchange(
					tokenRequest(await env.newCode()),
					null,
				);
				expect(answer.token_type).toBe('Bearer');
			});
		}

		it('is a TypeError on a server without dpop', async () => {
			const env = await dpopSetup({}, null);
			const client = await env.store.findClient(clientId);
			if (client === null) throw new Error('the spec client is missing');
			await env.store.upsertClient({ ...client, dpopBoundAccessTokens: true });
			const code = await env.newCode();
			const error = await env.oauth
				.exchange(tokenRequest(code), null)
				.catch((caught: unknown) => caught);
			expect(error).toBeInstanceOf(TypeError);
			expect((error as TypeError).message).toBe(
				'createOAuthServer: a client requires DPoP-bound access tokens (dpopBoundAccessTokens), but the server has no dpop option',
			);
			expect((error as TypeError).message).not.toContain(clientId);
		});
	});
});
