import { describe, expect, it } from 'bun:test';
import { fakeProvider } from '../../../test/social';
import { resolveSocial } from './resolve-social';

const type = { login: 'email', email: 'email' } as const;
const provider = fakeProvider('google').provider;
const resolveProvider = async () => null;

describe('resolveSocial with a resolver', () => {
	it('takes a resolver alone, with no static provider', () => {
		const resolved = resolveSocial({ resolveProvider }, type, 'user');

		expect(resolved?.providers.size).toBe(0);
		expect(resolved?.resolveProvider).toBe(resolveProvider);
	});

	it('takes static providers and a resolver together', () => {
		const resolved = resolveSocial(
			{ providers: { google: provider }, resolveProvider },
			type,
			'user',
		);

		expect([...(resolved?.providers.keys() ?? [])]).toEqual(['google']);
		expect(resolved?.resolveProvider).toBe(resolveProvider);
	});

	it('keeps the resolver null without one', () => {
		const resolved = resolveSocial(
			{ providers: { google: provider } },
			type,
			'user',
		);

		expect(resolved?.resolveProvider).toBeNull();
	});

	it('wants either providers or a resolver', () => {
		expect(() => resolveSocial({ providers: {} }, type, 'user')).toThrow(
			/at least one provider, or social\.resolveProvider/,
		);
		expect(() => resolveSocial({} as never, type, 'user')).toThrow(
			/at least one provider, or social\.resolveProvider/,
		);
	});

	it('wants the resolver to be a function', () => {
		expect(() =>
			resolveSocial({ resolveProvider: 'acme' as never }, type, 'user'),
		).toThrow(/resolveProvider must be a function/);
	});

	it('still checks the static names and providers', () => {
		expect(() =>
			resolveSocial(
				{ providers: { '1bad': provider }, resolveProvider },
				type,
				'user',
			),
		).toThrow(/lowercase letters/);
	});
});
