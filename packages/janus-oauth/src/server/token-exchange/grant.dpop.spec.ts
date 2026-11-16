import { describe, expect, it } from 'bun:test';
import { refused } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { dpopOf, dpopSetup, holder } from '../dpop/endpoint-proof.fixtures';
import { storeVariant } from './exchange.fixtures';
import { exchangerId, policyOption, withExchanger } from './grant.fixtures';

async function wire() {
	const env = await withExchanger(
		await dpopSetup({ tokenExchange: policyOption() }),
	);
	const proof = async (key = env.key) => dpopOf(await key.sign());
	return { ...env, proof };
}

describe('the token exchange grant: DPoP', () => {
	it('binds the new token to the key of the request proof', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const answer = await env.exchange(token, {}, { dpop: await env.proof() });
		expect(answer.token_type).toBe('DPoP');
		expect(
			(await env.store.findAccessToken(hashOAuthSecret(answer.access_token)))
				?.jkt,
		).toBe(env.key.jkt);
	});

	it('exchanges a DPoP-bound subject token with a proof of its key', async () => {
		const env = await wire();
		const { token } = await env.issue(
			env.owner,
			['read', 'write'],
			await env.proof(),
		);
		const answer = await env.exchange(token, {}, { dpop: await env.proof() });
		expect(answer.token_type).toBe('DPoP');
	});

	it('refuses a DPoP-bound subject token with no proof, or with another key', async () => {
		const env = await wire();
		const { token } = await env.issue(
			env.owner,
			['read', 'write'],
			await env.proof(),
		);
		expect(await refused(env.exchange(token))).toMatchObject({
			code: 'invalid_grant',
		});
		const other = await holder(env.clock.now());
		expect(
			await refused(env.exchange(token, {}, { dpop: await env.proof(other) })),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});

	it('cannot exchange a subject token and an actor token bound to different keys: one proof per request', async () => {
		const env = await wire();
		const other = await holder(env.clock.now());
		const subject = await env.issue(
			env.owner,
			['read', 'write'],
			await env.proof(),
		);
		const actor = await env.issue(
			env.bob,
			['read', 'write'],
			await env.proof(other),
		);
		const actorSecret = await storeVariant(env, actor.token, {
			clientId: exchangerId,
		});
		for (const key of [env.key, other]) {
			expect(
				await refused(
					env.exchange(
						subject.token,
						{ actor_token: actorSecret },
						{ dpop: await env.proof(key) },
					),
				),
			).toMatchObject({ code: 'invalid_dpop_proof' });
		}
	});

	it('exchanges a subject token and an actor token bound to the same key', async () => {
		const env = await wire();
		const subject = await env.issue(
			env.owner,
			['read', 'write'],
			await env.proof(),
		);
		const actor = await env.issue(
			env.bob,
			['read', 'write'],
			await env.proof(),
		);
		const actorSecret = await storeVariant(env, actor.token, {
			clientId: exchangerId,
		});
		const answer = await env.exchange(
			subject.token,
			{ actor_token: actorSecret },
			{ dpop: await env.proof() },
		);
		expect(answer.token_type).toBe('DPoP');
	});
});
