import { describe, expect, it } from 'bun:test';
import { bearer, resource, setup } from '../../../test/flow';
import { bearerCaller } from '../../bearer/caller';
import { protectedResource } from '../../http/protected-resource';
import { exchangerId, policyOption, withExchanger } from './grant.fixtures';

async function wire(mode: 'delegation' | 'impersonation' = 'delegation') {
	return withExchanger(setup({ tokenExchange: policyOption({ mode }) }));
}

describe('the resource side of a delegated token', () => {
	it('introspects act from the stored actor, and none for the original token', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		expect(
			await env.oauth.introspect({ token: answer.access_token }),
		).toMatchObject({
			active: true,
			sub: env.owner.id,
			act: { sub: exchangerId, client_id: exchangerId },
		});
		const plain = await env.oauth.introspect({ token });
		expect(plain).toMatchObject({ active: true });
		expect(plain).not.toHaveProperty('act');
	});

	it('introspects no act for an impersonation', async () => {
		const env = await wire('impersonation');
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		const introspected = await env.oauth.introspect({
			token: answer.access_token,
		});
		expect(introspected).toMatchObject({ active: true, sub: env.owner.id });
		expect(introspected).not.toHaveProperty('act');
	});

	it('authenticates the actor into the principal, absent for the original token', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		const principal = await env.oauth.authenticate(
			bearer(answer.access_token),
			{ resource },
		);
		expect(principal).toMatchObject({
			userId: env.owner.id,
			clientId: exchangerId,
			actor: { sub: exchangerId, clientId: exchangerId },
		});
		const original = await env.oauth.authenticate(bearer(token), { resource });
		expect(original).not.toBeNull();
		expect(original).not.toHaveProperty('actor');
	});

	it('carries the actor through bearerCaller', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		const callerOf = bearerCaller({
			accounts: { authenticate: async () => null },
			oauth: env.oauth,
			resource: protectedResource({
				resource,
				issuer: 'https://id.example.test',
				scopes: ['read'],
			}),
		});
		expect(await callerOf(bearer(answer.access_token))).toMatchObject({
			kind: 'oauth',
			userId: env.owner.id,
			actor: { sub: exchangerId, clientId: exchangerId },
		});
		const plain = await callerOf(bearer(token));
		expect(plain).not.toBeInstanceOf(Response);
		expect(plain).not.toHaveProperty('actor');
	});
});
