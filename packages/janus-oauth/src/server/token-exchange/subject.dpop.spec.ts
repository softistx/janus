import { describe, expect, it } from 'bun:test';
import { refused } from '../../../test/flow';
import { holder } from '../dpop/endpoint-proof.fixtures';
import { boundSetup } from '../dpop/resource.fixtures';
import { contextOf, pair } from './exchange.fixtures';
import { resolveSubject } from './subject';

describe('resolveSubject: DPoP-bound tokens', () => {
	it('accepts a bound token with a proof of its key', async () => {
		const env = await boundSetup();
		const ctx = contextOf(env);
		const found = await resolveSubject(ctx, pair(env.bound), env.key.jkt);
		expect(found.token.jkt).toBe(env.key.jkt);
	});

	it('refuses a bound token with no proof as invalid_grant', async () => {
		const env = await boundSetup();
		expect(
			await refused(resolveSubject(contextOf(env), pair(env.bound))),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it("refuses a bound token with another key's proof as invalid_dpop_proof", async () => {
		const env = await boundSetup();
		const other = await holder(env.clock.now());
		expect(
			await refused(resolveSubject(contextOf(env), pair(env.bound), other.jkt)),
		).toMatchObject({ code: 'invalid_dpop_proof' });
	});

	it('needs no proof for an unbound token, and ignores one', async () => {
		const env = await boundSetup();
		const ctx = contextOf(env);
		expect((await resolveSubject(ctx, pair(env.unbound))).token.jkt).toBe(
			undefined,
		);
		expect(
			(await resolveSubject(ctx, pair(env.unbound), env.key.jkt)).token.jkt,
		).toBe(undefined);
	});
});
