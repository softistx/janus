import { afterEach, describe, expect, test } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { rejection } from '../../test/oidc-server';
import { oidcConnections } from './oidc-connections';
import {
	record,
	rig,
	SECRET,
	tableSource,
	warnings,
} from './oidc-connections.fixtures';

let current: ReturnType<typeof rig> | undefined;
const start = (...args: Parameters<typeof rig>) => {
	current = rig(...args);
	return current;
};
afterEach(() => current?.close());

const refusal = async (run: Promise<unknown>) => {
	const error = await rejection(run);
	expect(error).toBeInstanceOf(SocialError);
	expect((error as SocialError).code).toBe('PROVIDER_ERROR');
	expect((error as SocialError).reason).toBe('refused');
	expect(`${(error as Error).message}`).not.toContain(SECRET);
};

describe('resolve', () => {
	test('an unknown id is null', async () => {
		const { connections } = start(['acme']);
		expect(await connections.resolve('nobody')).toBeNull();
	});

	test('a source failure propagates untouched', async () => {
		const failure = new Error('database down');
		const down = oidcConnections({
			source: {
				findConnection: async () => {
					throw failure;
				},
				findConnectionByDomain: async () => null,
			},
			redirectUri: 'https://app.example.test/callback',
		});
		expect(await rejection(down.resolve('acme'))).toBe(failure);
	});

	test('a provider is reused until the revision changes', async () => {
		const { connections, table } = start(['acme']);
		const first = await connections.resolve('acme');
		expect(first).not.toBeNull();
		expect(await connections.resolve('acme')).toBe(first);
		table.set('acme', record('acme', { revision: 2 }));
		const next = await connections.resolve('acme');
		expect(next).not.toBe(first);
		expect(await connections.resolve('acme')).toBe(next);
	});

	test('a new issuer rebuilds it too', async () => {
		const { connections, table } = start(['acme']);
		const first = await connections.resolve('acme');
		table.set('acme', record('acme', { issuer: 'https://idp-other.test' }));
		expect(await connections.resolve('acme')).not.toBe(first);
	});

	test('forget drops the kept provider', async () => {
		const { connections } = start(['acme']);
		const first = await connections.resolve('acme');
		connections.forget('acme');
		expect(await connections.resolve('acme')).not.toBe(first);
	});

	test('a record whose id is not the requested name is refused', async () => {
		const { connections, table } = start(['acme']);
		table.set('acme', record('other'));
		const warn = warnings();
		await refusal(connections.resolve('acme'));
		expect(warn).toHaveBeenCalledTimes(1);
		warn.mockRestore();
	});

	test('a mismatched id is refused even when a good provider is kept', async () => {
		const { connections, table } = start(['acme']);
		await connections.resolve('acme');
		table.set('acme', record('other'));
		const warn = warnings();
		await refusal(connections.resolve('acme'));
		warn.mockRestore();
	});

	test('a malformed record is refused with one warning naming the id, no value', async () => {
		const { connections, table } = start(['acme']);
		table.set('acme', { ...record('acme'), domains: 'acme.test', revision: 2 });
		const warn = warnings();
		await refusal(connections.resolve('acme'));
		expect(warn).toHaveBeenCalledTimes(1);
		const shown = JSON.stringify(warn.mock.calls[0]);
		expect(shown).toContain('acme');
		expect(shown).not.toContain(SECRET);
		expect(shown).not.toContain('acme.test');
		warn.mockRestore();
	});

	test('a record that is not an object is refused', async () => {
		const { connections, table } = start(['acme']);
		table.set('acme', 'not a record');
		const warn = warnings();
		await refusal(connections.resolve('acme'));
		warn.mockRestore();
	});

	test('a deleted connection stops resolving', async () => {
		const { connections, table } = start(['acme']);
		await connections.resolve('acme');
		table.delete('acme');
		expect(await connections.resolve('acme')).toBeNull();
	});
});

describe('home-realm discovery', () => {
	const owned = (domains: string[]) =>
		start(['acme', 'globex'], {}, { acme: { domains } });

	test('finds the connection that owns the domain, whatever the case', async () => {
		const { connections } = owned(['acme.test']);
		expect(await connections.forEmail('Ada@ACME.test')).toBe('acme');
		expect(await connections.forEmail('  ada@acme.test ')).toBe('acme');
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
