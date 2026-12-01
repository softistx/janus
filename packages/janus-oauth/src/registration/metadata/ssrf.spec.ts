import { describe, expect, it } from 'bun:test';
import { createClientMetadataFetcher } from './index';
import {
	clientId,
	document,
	fetcher,
	json,
	now,
	reason,
} from './metadata.fixtures';

describe('the metadata document fetcher', () => {
	describe('SSRF: addresses', () => {
		const literals = [
			'https://127.0.0.1/c.json',
			'https://10.0.0.5/c.json',
			'https://169.254.169.254/latest/meta-data',
			'https://192.168.0.1:8443/c.json',
			'https://[::1]/c.json',
			'https://[fe80::1]/c.json',
			'https://[fd00::1]/c.json',
			'https://[::ffff:127.0.0.1]/c.json',
			'https://[::ffff:7f00:1]/c.json',
			'https://0.0.0.0/c.json',
			'https://0x7f.1/c.json',
			'https://2130706433/c.json',
			'https://localhost/c.json',
			'https://app.localhost/c.json',
			'https://printer.local/c.json',
			'https://db.internal/c.json',
			'https://intranet/c.json',
		];
		it.each(literals)('refuses %s without a request', async (id) => {
			const { fetch, calls } = fetcher(() => json(document({ client_id: id })));
			expect(await reason(fetch(id, now))).toBe('blocked_address');
			expect(calls).toHaveLength(0);
		});

		it('refuses a literal even with resolve switched off', async () => {
			const { fetch, calls } = fetcher(() => json(document()), {
				resolve: false,
			});
			expect(await reason(fetch('https://127.0.0.1/c.json', now))).toBe(
				'blocked_address',
			);
			expect(calls).toHaveLength(0);
		});

		it('refuses a name that resolves to a private address, even among public ones', async () => {
			for (const address of [
				'127.0.0.1',
				'10.1.2.3',
				'169.254.169.254',
				'::1',
				'fc00::1',
				'::ffff:10.0.0.1',
			]) {
				const { fetch, calls } = fetcher(() => json(document()), {
					resolve: async () => ['93.184.216.34', address],
				});
				expect(await reason(fetch(clientId, now))).toBe('blocked_address');
				expect(calls).toHaveLength(0);
			}
		});

		it('refuses a name that does not resolve, or resolves to nothing', async () => {
			const failing = fetcher(() => json(document()), {
				resolve: async () => {
					throw new Error('ENOTFOUND');
				},
			});
			expect(await reason(failing.fetch(clientId, now))).toBe('unresolvable');
			const empty = fetcher(() => json(document()), {
				resolve: async () => [],
			});
			expect(await reason(empty.fetch(clientId, now))).toBe('unresolvable');
			expect(failing.calls.length + empty.calls.length).toBe(0);
		});

		it('resolves the host name in lower case, and only the host', async () => {
			const seen: string[] = [];
			const { fetch } = fetcher(() => json(document()), {
				resolve: async (host) => {
					seen.push(host);
					return ['93.184.216.34'];
				},
			});
			await fetch(clientId, now);
			expect(seen).toEqual(['client.example']);
		});

		it('trusts resolve: false for names, so a pinned transport owns the check', async () => {
			let resolved = false;
			const { fetch, calls } = fetcher(() => json(document()), {
				resolve: false,
			});
			resolved = calls.length > 0;
			await fetch(clientId, now);
			expect(resolved).toBe(false);
			expect(calls).toHaveLength(1);
		});
	});

	describe('SSRF: the allow-list', () => {
		it('refuses a host outside it, before any request', async () => {
			const { fetch, calls } = fetcher(() => json(document()), {
				allowHosts: ['other.example'],
			});
			expect(await reason(fetch(clientId, now))).toBe('host_not_allowed');
			expect(calls).toHaveLength(0);
		});
		it('takes exact names and *.suffix wildcards, case-insensitively, but not the bare suffix', async () => {
			const ok = fetcher(() => json(document()), {
				allowHosts: ['CLIENT.example'],
			});
			await expect(ok.fetch(clientId, now)).resolves.toBeDefined();
			const wild = fetcher(() => json(document()), {
				allowHosts: ['*.example'],
			});
			await expect(wild.fetch(clientId, now)).resolves.toBeDefined();
			const bare = fetcher(
				() => json(document({ client_id: 'https://example/c.json' })),
				{ allowHosts: ['*.example'] },
			);
			expect(await reason(bare.fetch('https://example/c.json', now))).toBe(
				'host_not_allowed',
			);
			const lookalike = fetcher(() => json(document()), {
				allowHosts: ['*.ent.example'],
			});
			expect(await reason(lookalike.fetch(clientId, now))).toBe(
				'host_not_allowed',
			);
		});
		it('does not lift the address check', async () => {
			const { fetch } = fetcher(() => json(document()), {
				allowHosts: ['client.example'],
				resolve: async () => ['10.0.0.1'],
			});
			expect(await reason(fetch(clientId, now))).toBe('blocked_address');
		});
		it.each([
			'',
			'*.',
			'https://client.example',
			'client.example/path',
			'client.example:8443',
		])('refuses the entry %p at wiring', (entry) => {
			expect(() =>
				createClientMetadataFetcher({ allowHosts: [entry] }),
			).toThrow(TypeError);
		});
	});
});
