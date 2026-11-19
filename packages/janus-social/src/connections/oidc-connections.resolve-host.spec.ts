import { afterEach, describe, expect, test } from 'bun:test';
import { oidcConnections } from './oidc-connections';
import { rig, tableSource } from './oidc-connections.fixtures';

let current: ReturnType<typeof rig> | undefined;
afterEach(() => current?.close());

describe('resolveHost option', () => {
	test('oidcConnections asks the injected resolver for the issuer host', async () => {
		const asked: string[] = [];
		const rigged = rig(['acme']);
		current = rigged;
		const connections = oidcConnections({
			source: tableSource(rigged.table),
			redirectUri: 'https://app.example.test/callback',
			fetch: rigged.fake.fetch,
			resolveHost: async (host) => {
				asked.push(host);
				return ['8.8.8.8'];
			},
		});
		const provider = await connections.resolve('acme');
		await provider?.authorizationUrl({
			state: 's'.repeat(40),
			nonce: 'n'.repeat(40),
			codeVerifier: 'v'.repeat(50),
			stepUp: null,
		});
		expect(asked).toContain('idp-acme.test');
	});

	test('a private answer from the resolver is refused', async () => {
		const rigged = rig(['acme']);
		current = rigged;
		const connections = oidcConnections({
			source: tableSource(rigged.table),
			redirectUri: 'https://app.example.test/callback',
			fetch: rigged.fake.fetch,
			resolveHost: async () => ['10.0.0.1'],
		});
		const provider = await connections.resolve('acme');
		await expect(
			provider?.authorizationUrl({
				state: 's'.repeat(40),
				nonce: 'n'.repeat(40),
				codeVerifier: 'v'.repeat(50),
				stepUp: null,
			}),
		).rejects.toThrow();
	});

	test('a non-function resolveHost is a TypeError', () => {
		expect(() =>
			oidcConnections({
				source: {
					findConnection: async () => null,
					findConnectionByDomain: async () => null,
				},
				redirectUri: 'https://app.example.test/callback',
				resolveHost: 'nope' as never,
			}),
		).toThrow(/resolveHost/);
	});
});
