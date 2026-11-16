import { describe, expect, it } from 'bun:test';
import { setup } from '../../../test/flow';
import { resolveTokenExchange } from './options';

const policy = () => ({ mode: 'delegation' as const });

describe('the tokenExchange option', () => {
	it('resolves to false when the option is absent', () => {
		expect(resolveTokenExchange({})).toBe(false);
	});

	it('resolves to the policy hook when the option is given', () => {
		const resolved = resolveTokenExchange({ tokenExchange: { policy } });
		expect(resolved).not.toBe(false);
		expect(resolved === false ? null : resolved.policy).toBe(policy);
	});

	it('is a TypeError at wiring without a policy function, naming the option', () => {
		for (const bad of [{}, { policy: 'allow' }, { policy: null }]) {
			expect(() =>
				resolveTokenExchange({ tokenExchange: bad as never }),
			).toThrow(TypeError);
			expect(() =>
				resolveTokenExchange({ tokenExchange: bad as never }),
			).toThrow('createOAuthServer: tokenExchange.policy must be a function');
		}
	});

	it('is checked by createOAuthServer', () => {
		expect(() => setup({ tokenExchange: {} as never })).toThrow(
			'tokenExchange.policy',
		);
		expect(() => setup({ tokenExchange: { policy } })).not.toThrow();
	});
});
