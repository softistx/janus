import { describe, expect, test } from 'bun:test';
import { checkConnection } from './check';
import { record } from './oidc-connections.fixtures';

describe('checkConnection: hostedDomain', () => {
	test('accepts a domain and lowercases it', () => {
		expect(
			checkConnection(record('acme', { hostedDomain: 'Acme.COM' }))
				.hostedDomain,
		).toBe('acme.com');
	});

	test('stores a Unicode domain as punycode', () => {
		expect(
			checkConnection(record('acme', { hostedDomain: 'bücher.example' }))
				.hostedDomain,
		).toBe('xn--bcher-kva.example');
	});

	test('drops one trailing dot', () => {
		expect(
			checkConnection(record('acme', { hostedDomain: 'acme.com.' }))
				.hostedDomain,
		).toBe('acme.com');
	});

	test('leaves the field out when it is not set', () => {
		expect('hostedDomain' in checkConnection(record('acme'))).toBe(false);
	});

	test.each([
		'',
		' ',
		'acme',
		'ada@acme.com',
		'acme com',
		'*.acme.com',
		'https://acme.com',
		42,
		null,
		true,
	])('refuses %p', (value) => {
		expect(() =>
			checkConnection(record('acme', { hostedDomain: value })),
		).toThrow('"hostedDomain" must be a domain');
	});
});
