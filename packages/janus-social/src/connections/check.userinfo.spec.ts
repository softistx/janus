import { describe, expect, test } from 'bun:test';
import { checkConnection } from './check';
import { record } from './oidc-connections.fixtures';

describe('checkConnection: userinfo', () => {
	test('accepts the opt-in and keeps it', () => {
		expect(checkConnection(record('acme', { userinfo: true })).userinfo).toBe(
			true,
		);
		expect(checkConnection(record('acme', { userinfo: false })).userinfo).toBe(
			false,
		);
	});

	test('is absent from a record that does not set it', () => {
		expect('userinfo' in checkConnection(record('acme'))).toBe(false);
	});

	test('refuses a value that is not a boolean', () => {
		expect(() => checkConnection(record('acme', { userinfo: 'yes' }))).toThrow(
			'"userinfo" must be a boolean',
		);
	});

	test('refuses userinfo with dpop', () => {
		expect(() =>
			checkConnection(record('acme', { userinfo: true, dpop: true })),
		).toThrow('"userinfo" cannot be combined with "dpop"');
		expect(
			checkConnection(record('acme', { userinfo: false, dpop: true })).dpop,
		).toBe(true);
	});
});
