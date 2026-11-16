import { describe, expect, it } from 'bun:test';
import { clientId, refused } from '../../../test/flow';
import { holder } from '../dpop/endpoint-proof.fixtures';
import { boundSetup } from '../dpop/resource.fixtures';
import { resolveActor } from './actor';
import { contextOf, pair } from './exchange.fixtures';

describe('resolveActor: DPoP-bound tokens', () => {
	it('accepts a bound actor token with a proof of its key', async () => {
		const env = await boundSetup();
		const actor = await resolveActor(
			contextOf(env),
			pair(undefined, env.bound),
			clientId,
			env.key.jkt,
		);
		expect(actor).toEqual({ sub: env.user.id, clientId });
	});

	it('refuses a bound actor token with no proof as invalid_grant', async () => {
		const env = await boundSetup();
		expect(
			await refused(
				resolveActor(contextOf(env), pair(undefined, env.bound), clientId),
			),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it("refuses a bound actor token with another key's proof as invalid_dpop_proof", async () => {
		const env = await boundSetup();
		const other = await holder(env.clock.now());
		expect(
			await refused(
				resolveActor(
					contextOf(env),
					pair(undefined, env.bound),
					clientId,
					other.jkt,
				),
			),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});
});
