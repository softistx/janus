import { afterEach, describe, expect, test } from 'bun:test';
import { SocialError } from '@softistx/janus';
import { rejection } from '../../test/oidc-server';
import { oidcConnections } from './oidc-connections';
import { record, rig, SECRET, warnings } from './oidc-connections.fixtures';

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

	test('an edit with the same revision takes effect on the next resolve', async () => {
		const { connections, table } = start(['acme']);
		await connections.resolve('acme');
		table.set('acme', record('acme', { scopes: ['openid', 'groups'] }));
		const provider = await connections.resolve('acme');
		const url = await provider?.authorizationUrl({
			state: 's'.repeat(40),
			nonce: 'n'.repeat(40),
			codeVerifier: 'v'.repeat(50),
			stepUp: null,
		});
		expect(url?.searchParams.get('scope')).toBe('openid groups');
	});

	test('a malformed edit with the same revision is refused with a warning', async () => {
		const { connections, table } = start(['acme']);
		await connections.resolve('acme');
		table.set('acme', { ...record('acme'), domains: 'acme.test' });
		const warn = warnings();
		await refusal(connections.resolve('acme'));
		expect(warn).toHaveBeenCalledTimes(1);
		warn.mockRestore();
	});

	test('concurrent resolves each answer a provider', async () => {
		const { connections } = start(['acme']);
		const all = await Promise.all(
			Array.from({ length: 10 }, () => connections.resolve('acme')),
		);
		expect(all.every((provider) => provider !== null)).toBe(true);
	});

	test('forget is accepted and changes nothing', async () => {
		const { connections } = start(['acme']);
		connections.forget('acme');
		expect(await connections.resolve('acme')).not.toBeNull();
	});

	test('a name that is not a provider name never reaches the source or the warning', async () => {
		let asked = 0;
		const warn = warnings();
		const probe = oidcConnections({
			source: {
				findConnection: async () => {
					asked += 1;
					return null;
				},
				findConnectionByDomain: async () => null,
			},
			redirectUri: 'https://app.example.test/callback',
		});
		for (const name of ['Evil\nFAKE LOG LINE', 'ACME', '', 'a'.repeat(40), 7]) {
			expect(await probe.resolve(name as never)).toBeNull();
		}
		expect(asked).toBe(0);
		expect(warn).not.toHaveBeenCalled();
		warn.mockRestore();
	});

	test('fifty refusals of the same record warn once, and resolving fine re-arms it', async () => {
		const { connections, table } = start(['acme']);
		const good = table.get('acme');
		table.set('acme', { ...record('acme'), domains: 'acme.test' });
		const warn = warnings();
		for (let i = 0; i < 50; i += 1) {
			await refusal(connections.resolve('acme'));
		}
		expect(warn).toHaveBeenCalledTimes(1);
		table.set('acme', good);
		expect(await connections.resolve('acme')).not.toBeNull();
		table.set('acme', { ...record('acme'), domains: 'acme.test' });
		await refusal(connections.resolve('acme'));
		expect(warn).toHaveBeenCalledTimes(2);
		warn.mockRestore();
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
