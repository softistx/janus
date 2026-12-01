import { describe, expect, it } from 'bun:test';
import { createGuardedFetch } from './guarded-fetch';
import type { CheckedAddresses } from './pinned';

function setup(addresses: readonly string[] = ['93.184.216.34']) {
	const seen: { url: string; checked: CheckedAddresses }[] = [];
	const guarded = createGuardedFetch({
		resolve: async () => addresses,
		transport: async (url, _init, checked) => {
			seen.push({ url, checked });
			return new Response(null, { status: 200 });
		},
	});
	return { guarded, seen };
}

const refused = async (promise: Promise<unknown>) =>
	promise.then(
		() => null,
		(error: { reason?: string }) => error.reason ?? 'other',
	);

describe('createGuardedFetch', () => {
	it('connects to the addresses that passed, not to the name', async () => {
		const { guarded, seen } = setup(['93.184.216.34', '2606:2800:220:1::1']);
		const response = await guarded('https://client.example/logout', {});
		expect(response.status).toBe(200);
		expect(seen).toEqual([
			{
				url: 'https://client.example/logout',
				checked: { addresses: ['93.184.216.34', '2606:2800:220:1::1'] },
			},
		]);
	});

	it.each([
		'https://127.0.0.1/logout',
		'https://[::1]/logout',
		'https://169.254.169.254/latest',
		'https://localhost/logout',
		'https://intranet/logout',
	])('refuses %s before any request', async (url) => {
		const { guarded, seen } = setup();
		expect(await refused(guarded(url, {}))).toBe('blocked_address');
		expect(seen).toHaveLength(0);
	});

	it('refuses a name that resolves to a private address, even beside a public one', async () => {
		const { guarded, seen } = setup(['93.184.216.34', '10.0.0.5']);
		expect(await refused(guarded('https://client.example/l', {}))).toBe(
			'blocked_address',
		);
		expect(seen).toHaveLength(0);
	});

	it('refuses a name that does not resolve', async () => {
		const { guarded } = setup([]);
		expect(await refused(guarded('https://client.example/l', {}))).toBe(
			'unresolvable',
		);
	});

	it('refuses a URL that is not https:', async () => {
		const { guarded, seen } = setup();
		expect(await refused(guarded('http://client.example/l', {}))).toBe(
			'invalid_document',
		);
		expect(seen).toHaveLength(0);
	});

	it('stops waiting for the lookup when the signal aborts', async () => {
		const guarded = createGuardedFetch({
			resolve: () => new Promise<readonly string[]>(() => {}),
			transport: async () => new Response(null, { status: 200 }),
		});
		const started = Date.now();
		await expect(
			guarded('https://client.example/l', {
				signal: AbortSignal.timeout(20),
			}),
		).rejects.toMatchObject({ name: 'TimeoutError' });
		expect(Date.now() - started).toBeLessThan(1000);
	});

	it('refuses at once when the signal is already aborted', async () => {
		const { guarded, seen } = setup();
		const controller = new AbortController();
		controller.abort();
		await expect(
			guarded('https://client.example/l', { signal: controller.signal }),
		).rejects.toMatchObject({ name: 'AbortError' });
		expect(seen).toHaveLength(0);
	});

	describe('allowHosts and allowPorts', () => {
		const limited = (options: {
			allowHosts?: string[];
			allowPorts?: number[];
		}) => {
			const seen: string[] = [];
			const guarded = createGuardedFetch({
				...options,
				resolve: async () => ['93.184.216.34'],
				transport: async (url) => {
					seen.push(url);
					return new Response(null, { status: 200 });
				},
			});
			return { guarded, seen };
		};

		it('refuses a host outside allowHosts before resolving', async () => {
			const { guarded, seen } = limited({ allowHosts: ['*.example.com'] });
			expect(await refused(guarded('https://other.test/l', {}))).toBe(
				'host_not_allowed',
			);
			expect(seen).toHaveLength(0);
			const ok = await guarded('https://a.example.com/l', {});
			expect(ok.status).toBe(200);
		});

		it('refuses a port outside allowPorts, reading no port as 443', async () => {
			const { guarded, seen } = limited({ allowPorts: [443] });
			expect(await refused(guarded('https://client.example:8443/l', {}))).toBe(
				'port_not_allowed',
			);
			expect(seen).toHaveLength(0);
			expect((await guarded('https://client.example/l', {})).status).toBe(200);
		});

		it('takes a listed port', async () => {
			const { guarded } = limited({ allowPorts: [8443] });
			expect((await guarded('https://client.example:8443/l', {})).status).toBe(
				200,
			);
		});

		it.each([0, 65536, 1.5, Number.NaN])(
			'refuses %p in allowPorts at wiring',
			(port) => {
				expect(() => createGuardedFetch({ allowPorts: [port] })).toThrow(
					TypeError,
				);
			},
		);
	});

	describe('allowHosts entries', () => {
		it.each([
			'',
			'  ',
			'*.',
			'https://client.example',
			'client.example/path',
			'client.example:8443',
			'*',
			' client.example',
			'[',
			'[]',
			'[x]',
			'[:]',
			'[...]',
			'[1.2.3.4]',
			'[::1]/a]',
			'[::ffff:1.2.3.4]',
			'[2606:4700:0::1]',
		])('refuses %p at wiring', (entry) => {
			expect(() => createGuardedFetch({ allowHosts: [entry] })).toThrow(
				TypeError,
			);
		});
		it.each(['[::1]', '[2606:4700::1]', '[::ffff:102:304]'])(
			'takes the IPv6 literal %p at wiring',
			(entry) => {
				expect(() => createGuardedFetch({ allowHosts: [entry] })).not.toThrow();
			},
		);
		it('names the canonical form of an IPv6 entry that is not one', () => {
			expect(() =>
				createGuardedFetch({ allowHosts: ['[::ffff:1.2.3.4]'] }),
			).toThrow('write it as [::ffff:102:304]');
			expect(() =>
				createGuardedFetch({ allowHosts: ['[2606:4700:0::1]'] }),
			).toThrow('write it as [2606:4700::1]');
		});
		it('takes a bracketed IPv6 literal, as url.hostname writes it', async () => {
			const guarded = createGuardedFetch({
				allowHosts: ['[2606:4700::1]'],
				transport: async () => new Response(null, { status: 200 }),
			});
			expect((await guarded('https://[2606:4700::1]/l', {})).status).toBe(200);
			expect(await refused(guarded('https://[2606:4700::2]/l', {}))).toBe(
				'host_not_allowed',
			);
		});
		it('takes an exact name and a *.suffix', () => {
			expect(() =>
				createGuardedFetch({ allowHosts: ['client.example', '*.example.com'] }),
			).not.toThrow();
		});
	});

	it('words a refusal like the metadata fetcher', async () => {
		const guarded = createGuardedFetch({
			allowHosts: ['client.example'],
			allowPorts: [443],
			resolve: async () => ['93.184.216.34'],
			transport: async () => new Response(null),
		});
		await expect(guarded('https://other.test/l', {})).rejects.toThrow(
			'the host is not an allowed host',
		);
		await expect(guarded('https://client.example:8443/l', {})).rejects.toThrow(
			'the port is not an allowed port',
		);
	});
});
