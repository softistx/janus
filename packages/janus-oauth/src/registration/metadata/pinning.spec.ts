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

/** A fetcher whose transport records the checked addresses it was handed. */
function recording(options: Parameters<typeof fetcher>[1] = {}) {
	const seen: unknown[] = [];
	const fetch = createClientMetadataFetcher({
		fetch: async (url, _init, checked) => {
			seen.push(checked);
			return json(document({ client_id: url }));
		},
		...options,
	});
	return { fetch, seen };
}

describe('the metadata document fetcher', () => {
	describe('the checked addresses', () => {
		it('hands the transport the addresses the check accepted, not a second lookup', async () => {
			// A rebinding resolver: public for the check, loopback afterwards.
			let lookups = 0;
			const { fetch, seen } = recording({
				resolve: async () =>
					lookups++ === 0 ? ['93.184.216.34', '2606:4700::1'] : ['127.0.0.1'],
			});
			await fetch(clientId, now);
			expect(lookups).toBe(1);
			expect(seen).toEqual([{ addresses: ['93.184.216.34', '2606:4700::1'] }]);
		});
		it('hands over an address written in the URL, without brackets', async () => {
			const { fetch, seen } = recording({ resolve: false });
			await fetch('https://93.184.216.34/c.json', now);
			await fetch('https://[2606:4700::1]/c.json', now);
			expect(seen).toEqual([
				{ addresses: ['93.184.216.34'] },
				{ addresses: ['2606:4700::1'] },
			]);
		});
		it('hands over none for a name when resolve is off', async () => {
			const { fetch, seen } = recording({ resolve: false });
			await fetch(clientId, now);
			expect(seen).toEqual([{ addresses: [] }]);
		});
	});

	describe('allowPorts', () => {
		const onPort = 'https://client.example:8443/oauth/client.json';

		it('takes any port by default', async () => {
			const { fetch } = fetcher((url) => json(document({ client_id: url })));
			await expect(fetch(onPort, now)).resolves.toBeDefined();
		});
		it('refuses a port outside the list before resolving or connecting', async () => {
			let resolved = false;
			const { fetch, calls } = fetcher(() => json(document()), {
				allowPorts: [443],
				resolve: async () => {
					resolved = true;
					return ['93.184.216.34'];
				},
			});
			expect(await reason(fetch(onPort, now))).toBe('port_not_allowed');
			expect(resolved).toBe(false);
			expect(calls).toHaveLength(0);
		});
		it('reads a URL without a port as port 443, and refuses an explicit :443 as not canonical', async () => {
			const { fetch } = fetcher((url) => json(document({ client_id: url })), {
				allowPorts: [443],
			});
			await expect(fetch(clientId, now)).resolves.toBeDefined();
			expect(
				await reason(
					fetch('https://client.example:443/oauth/client.json', now),
				),
			).toBe('invalid_client_id');
		});
		it('takes a listed port', async () => {
			const { fetch } = fetcher((url) => json(document({ client_id: url })), {
				allowPorts: [443, 8443],
			});
			await expect(fetch(onPort, now)).resolves.toBeDefined();
		});
		it.each([0, 65536, 44.3, Number.NaN])(
			'refuses %p in the list at wiring',
			(port) => {
				expect(() =>
					createClientMetadataFetcher({ allowPorts: [port] }),
				).toThrow(TypeError);
			},
		);
	});
});
