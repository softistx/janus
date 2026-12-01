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
});
