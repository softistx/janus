import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import { jwtSetup } from '../../jwt/jwt.fixtures';
import { exchangerId, policyOption, withExchanger } from './grant.fixtures';

async function wire(mode: 'delegation' | 'impersonation') {
	return withExchanger(
		await jwtSetup({ tokenExchange: policyOption({ mode }) }),
	);
}

describe('the token exchange grant: JWT access tokens', () => {
	it('carries act { sub, client_id } in delegation', async () => {
		const env = await wire('delegation');
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		expect(decodeJwt(answer.access_token)).toMatchObject({
			sub: env.owner.id,
			client_id: exchangerId,
			act: { sub: exchangerId, client_id: exchangerId },
		});
	});

	it('carries no act in impersonation', async () => {
		const env = await wire('impersonation');
		const { token } = await env.issue();
		const claims = decodeJwt((await env.exchange(token)).access_token);
		expect(claims.sub).toBe(env.owner.id);
		expect('act' in claims).toBe(false);
	});
});
