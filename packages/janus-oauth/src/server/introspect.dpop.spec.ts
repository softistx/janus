import { describe, expect, it } from 'bun:test';
import { boundSetup } from './dpop/resource.fixtures';

describe('introspect with DPoP', () => {
	it('answers token_type DPoP and cnf.jkt for a bound token (RFC 9449 §6.2)', async () => {
		const env = await boundSetup();
		expect(await env.oauth.introspect({ token: env.bound })).toMatchObject({
			active: true,
			token_type: 'DPoP',
			cnf: { jkt: env.key.jkt },
		});
	});

	it('keeps Bearer and no cnf for an unbound token', async () => {
		const env = await boundSetup();
		const answer = await env.oauth.introspect({ token: env.unbound });
		expect(answer).toMatchObject({ active: true, token_type: 'Bearer' });
		expect(answer).not.toHaveProperty('cnf');
	});
});
