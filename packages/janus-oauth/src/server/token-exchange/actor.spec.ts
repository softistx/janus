import { describe, expect, it } from 'bun:test';
import { clientId, confidentialId, refused } from '../../../test/flow';
import { resolveActor } from './actor';
import { exchangeEnv, pair, storeVariant, without } from './exchange.fixtures';
import { ACCESS_TOKEN_TYPE } from './token-pair';

describe('resolveActor', () => {
	it('is the exchanging client itself when there is no actor_token', async () => {
		const env = await exchangeEnv();
		expect(await resolveActor(env.ctx, {}, confidentialId)).toEqual({
			sub: confidentialId,
			clientId: confidentialId,
		});
	});

	it('takes the actor token user as sub, and the exchanging client as clientId', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue(env.bob);
		const actor = await resolveActor(env.ctx, pair(undefined, token), clientId);
		expect(actor).toEqual({ sub: env.bob.id, clientId });
	});

	it('refuses a token type without a token, and a token without a type', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue(env.bob);
		expect(
			await refused(
				resolveActor(
					env.ctx,
					without(pair(undefined, token), 'actor_token'),
					clientId,
				),
			),
		).toMatchObject({ code: 'invalid_request' });
		expect(
			await refused(
				resolveActor(
					env.ctx,
					without(pair(undefined, token), 'actor_token_type'),
					clientId,
				),
			),
		).toMatchObject({ code: 'invalid_request' });
	});

	it('refuses an actor_token_type other than the access-token URN', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue(env.bob);
		expect(
			await refused(
				resolveActor(
					env.ctx,
					pair(undefined, token, {
						actor: 'urn:ietf:params:oauth:token-type:jwt',
					}),
					clientId,
				),
			),
		).toMatchObject({ code: 'invalid_request' });
	});

	it('refuses an unknown, lapsed or revoked actor token with invalid_grant', async () => {
		const env = await exchangeEnv();
		const revoked = await env.issue(env.bob);
		await env.store.revokeGrant(revoked.grantId, env.clock.now());
		const lapsed = await env.issue(env.bob);
		env.clock.advance(3_600_000);
		for (const token of ['unknown-token-77c', revoked.token, lapsed.token]) {
			const error = await refused(
				resolveActor(env.ctx, pair(undefined, token), clientId),
			);
			expect(error).toMatchObject({ code: 'invalid_grant' });
			expect((error as Error).message).not.toContain(token);
		}
	});

	it('refuses an actor token issued to another client with invalid_grant', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue(env.bob);
		expect(
			await refused(
				resolveActor(env.ctx, pair(undefined, token), confidentialId),
			),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it('refuses an actor token that already has an actor with invalid_grant', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue(env.bob);
		const delegated = await storeVariant(env, token, {
			actor: { sub: 'someone', clientId },
		});
		expect(
			await refused(
				resolveActor(env.ctx, pair(undefined, delegated), clientId),
			),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it('refuses an exchanged actor token, impersonation included, with invalid_grant', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue(env.bob);
		// Issued to the exchanging client under another client's grant: an exchanged token.
		const exchanged = await storeVariant(env, token, {
			clientId: 'exchanger-1',
		});
		const error = await refused(
			resolveActor(env.ctx, pair(undefined, exchanged), 'exchanger-1'),
		);
		expect(error).toMatchObject({ code: 'invalid_grant' });
		expect((error as Error).message).toBe(
			'the actor token was itself exchanged: it cannot act',
		);
	});

	it('refuses a repeated actor_token with invalid_request', async () => {
		const env = await exchangeEnv();
		const { token } = await env.issue(env.bob);
		const params = new URLSearchParams([
			['actor_token', token],
			['actor_token', token],
			['actor_token_type', ACCESS_TOKEN_TYPE],
		]);
		expect(
			await refused(resolveActor(env.ctx, params, clientId)),
		).toMatchObject({ code: 'invalid_request' });
	});
});
