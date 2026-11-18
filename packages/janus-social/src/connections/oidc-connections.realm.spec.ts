import { afterEach, describe, expect, test } from 'bun:test';
import { rejection } from '../../test/oidc-server';
import { oidcConnections } from './oidc-connections';
import { rig, tableSource } from './oidc-connections.fixtures';

let current: ReturnType<typeof rig> | undefined;
const start = (...args: Parameters<typeof rig>) => {
	current = rig(...args);
	return current;
};
afterEach(() => current?.close());

describe('home-realm discovery', () => {
	const owned = (domains: string[]) =>
		start(['acme', 'globex'], {}, { acme: { domains } });

	test('finds the connection that owns the domain, whatever the case', async () => {
		const { connections } = owned(['acme.test']);
		expect(await connections.forEmail('Ada@ACME.test')).toBe('acme');
		expect(await connections.forEmail('  ada@acme.test ')).toBeNull();
		expect(await connections.forEmail('ada@globex.test')).toBe('globex');
	});

	test('reads a unicode domain as its punycode form', async () => {
		const { connections } = owned(['bücher.example']);
		expect(await connections.forEmail('ada@bücher.example')).toBe('acme');
		expect(await connections.forEmail('ada@BÜCHER.example')).toBe('acme');
		expect(await connections.forEmail('ada@xn--bcher-kva.example')).toBe(
			'acme',
		);
	});

	test('an unknown domain or a subdomain is null', async () => {
		const { connections } = owned(['acme.test']);
		expect(await connections.forEmail('ada@nowhere.test')).toBeNull();
		expect(await connections.forEmail('ada@sub.acme.test')).toBeNull();
	});

	test('something that is not an address is null, and asks nothing', async () => {
		let asked = 0;
		const source = tableSource(new Map());
		const counting = oidcConnections({
			source: {
				...source,
				findConnectionByDomain: async (domain) => {
					asked += 1;
					return source.findConnectionByDomain(domain);
				},
			},
			redirectUri: 'https://app.example.test/callback',
		});
		for (const bad of [
			'',
			'ada',
			'@acme.test',
			'a@b@acme.test',
			'ada@',
			'ada@localhost',
			'ada@127.0.0.1',
		]) {
			expect(await counting.forEmail(bad)).toBeNull();
		}
		expect(await counting.forEmail(undefined as never)).toBeNull();
		expect(asked).toBe(0);
	});

	test('a source failure propagates', async () => {
		const failure = new Error('database down');
		const down = oidcConnections({
			source: {
				findConnection: async () => null,
				findConnectionByDomain: async () => {
					throw failure;
				},
			},
			redirectUri: 'https://app.example.test/callback',
		});
		expect(await rejection(down.forEmail('ada@acme.test'))).toBe(failure);
	});
});

describe('wiring', () => {
	const source = tableSource(new Map());
	const good = { source, redirectUri: 'https://app.example.test/callback' };
	const bad = (over: Record<string, unknown>) =>
		expect(() => oidcConnections({ ...good, ...over } as never)).toThrow(
			TypeError,
		);

	test('the good options build', () => {
		expect(() => oidcConnections(good)).not.toThrow();
		expect(() =>
			oidcConnections({ ...good, redirectUri: 'http://localhost:3000/cb' }),
		).not.toThrow();
	});

	test('bad options throw a TypeError at construction', () => {
		expect(() => oidcConnections(undefined as never)).toThrow(TypeError);
		bad({ source: undefined });
		bad({ source: { findConnection: async () => null } });
		bad({ redirectUri: undefined });
		bad({ redirectUri: 'http://app.example.test/callback' });
		bad({ fetch: 'fetch' });
		bad({ timeout: 0 });
		bad({ allowUrl: true });
		bad({ cache: 5 });
		bad({ cache: { max: 0 } });
		bad({ cache: { idleMs: 1.5 } });
		bad({ clock: {} });
	});

	test('the message names the option and never its value', () => {
		const error = (() => {
			try {
				oidcConnections({ ...good, redirectUri: 'http://SECRET-host.test/cb' });
			} catch (caught) {
				return caught as Error;
			}
			throw new Error('expected a TypeError');
		})();
		expect(error.message).toContain('redirectUri');
		expect(error.message).not.toContain('SECRET-host');
	});
});
