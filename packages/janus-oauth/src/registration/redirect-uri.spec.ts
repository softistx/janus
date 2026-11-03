import { describe, expect, it } from 'bun:test';
import { redirectUriAllowed, redirectUriProblem } from './redirect-uri';

describe('redirectUriProblem', () => {
	it.each([
		'https://claude.ai/api/mcp/auth_callback',
		'https://client.example/cb?x=1',
		'http://localhost:8123/callback',
		'http://127.0.0.1/cb',
		'http://[::1]:9/cb',
	])('allows %s', (uri) => {
		expect(redirectUriProblem(uri)).toBeNull();
	});

	it.each([
		['http://client.example/cb', 'http off loopback'],
		['http://localhost.evil.example/cb', 'a loopback look-alike'],
		['http://127.0.0.2/cb', 'another loopback address'],
		['myapp://callback', 'a custom scheme'],
		['javascript:alert(1)', 'javascript'],
		['https://client.example/cb#frag', 'a fragment'],
		['https://user:pw@client.example/cb', 'credentials'],
		['https://*.example.com/cb', 'a wildcard host'],
		['https://client.example/*', 'a wildcard path'],
		['/relative', 'a relative URI'],
		['', 'empty'],
		[`https://client.example/${'a'.repeat(2100)}`, 'too long'],
	])('refuses %s (%s)', (uri) => {
		expect(redirectUriProblem(uri)).not.toBeNull();
	});
});

describe('redirectUriAllowed', () => {
	const allowed = [
		'https://claude.ai/api/mcp/auth_callback',
		'http://127.0.0.1/callback',
		'http://localhost:7000/fixed',
	];

	it('matches exactly', () => {
		expect(redirectUriAllowed(allowed[0] ?? '', allowed)).toBe(true);
		expect(
			redirectUriAllowed('https://claude.ai/api/mcp/auth_callback/', allowed),
		).toBe(false);
		expect(
			redirectUriAllowed(
				'https://claude.ai/api/mcp/auth_callback?a=1',
				allowed,
			),
		).toBe(false);
		expect(
			redirectUriAllowed('https://claude.com/api/mcp/auth_callback', allowed),
		).toBe(false);
	});

	it('lets a loopback entry without a port take any port, same host, path and query', () => {
		expect(redirectUriAllowed('http://127.0.0.1:53211/callback', allowed)).toBe(
			true,
		);
		expect(redirectUriAllowed('http://127.0.0.1/callback', allowed)).toBe(true);
		expect(redirectUriAllowed('http://127.0.0.1:53211/other', allowed)).toBe(
			false,
		);
		expect(redirectUriAllowed('http://localhost:53211/callback', allowed)).toBe(
			false,
		);
		expect(
			redirectUriAllowed('https://127.0.0.1:53211/callback', allowed),
		).toBe(false);
	});

	it('keeps an entry that names a port exact', () => {
		expect(redirectUriAllowed('http://localhost:7000/fixed', allowed)).toBe(
			true,
		);
		expect(redirectUriAllowed('http://localhost:7001/fixed', allowed)).toBe(
			false,
		);
	});

	it('never lets a loopback entry cover a public host', () => {
		expect(
			redirectUriAllowed('http://127.0.0.1.evil.example/callback', allowed),
		).toBe(false);
	});
});

describe('redirectUriAllowed with a malformed stored entry', () => {
	it('matches nothing instead of throwing', () => {
		expect(
			redirectUriAllowed('http://localhost:8123/cb', ['not a url', '::']),
		).toBe(false);
	});
});
