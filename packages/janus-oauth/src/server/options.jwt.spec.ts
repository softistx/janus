import { describe, expect, it } from 'bun:test';
import { setup } from '../../test/flow';
import { createMemorySigningKeys } from '../keys/memory';

describe('accessTokens option', () => {
	it('accepts opaque and jwt with keys', () => {
		expect(() => setup({ accessTokens: { format: 'opaque' } })).not.toThrow();
		expect(() =>
			setup({
				accessTokens: { format: 'jwt', keys: createMemorySigningKeys() },
			}),
		).not.toThrow();
	});

	it('refuses jwt without keys, an unknown format, and a store missing a method', () => {
		const bad = (accessTokens: unknown) => () =>
			// biome-ignore lint/suspicious/noExplicitAny: the point is a value the types refuse
			setup({ accessTokens } as any);
		expect(bad({ format: 'jwt' })).toThrow(
			"createOAuthServer: accessTokens.format must be 'opaque' or 'jwt' (with keys)",
		);
		expect(bad({ format: 'paseto', keys: createMemorySigningKeys() })).toThrow(
			TypeError,
		);
		expect(bad({ format: 'jwt', keys: {} })).toThrow(
			'createOAuthServer: accessTokens.keys: the store has no findKeys() method',
		);
	});
});
