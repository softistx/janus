import { describe, expect, test } from 'bun:test';
import { publicDns } from '../../test/issuer';
import { guardedFetch } from './guarded-fetch';
import { fake, ok, refusal, URL_OK } from './guarded-fetch.fixtures';

describe('guardedFetch requests', () => {
	test('passes a public request, with redirect manual, and returns the body', async () => {
		const { fetch, seen } = fake(ok());
		const guarded = guardedFetch({ fetch, resolveHost: publicDns });
		const response = await guarded(URL_OK, { method: 'POST' });
		expect(await response.json()).toEqual({ a: 1 });
		expect(seen.calls[0]?.init?.redirect).toBe('manual');
		expect(seen.calls[0]?.init?.method).toBe('POST');
	});

	test('refuses an http URL and a private literal before calling fetch', async () => {
		const { fetch, seen } = fake(ok());
		const guarded = guardedFetch({ fetch, resolveHost: publicDns });
		expect((await refusal(guarded('http://idp.acme.test/'))).code).toBe('url');
		expect((await refusal(guarded('https://169.254.169.254/'))).code).toBe(
			'url',
		);
		expect((await refusal(guarded('https://localhost/'))).code).toBe('url');
		expect((await refusal(guarded('not a url'))).code).toBe('url');
		expect(seen.calls).toHaveLength(0);
	});

	test('accepts a URL object and a Request', async () => {
		const { fetch } = fake(ok());
		const guarded = guardedFetch({ fetch, resolveHost: publicDns });
		await guarded(new URL(URL_OK));
		await guarded(new Request(URL_OK));
		expect((await refusal(guarded(new Request('http://x.test/')))).code).toBe(
			'url',
		);
	});

	test('allowUrl narrows, and cannot widen', async () => {
		const { fetch, seen } = fake(ok());
		const no = guardedFetch({
			fetch,
			resolveHost: publicDns,
			allowUrl: () => false,
		});
		expect((await refusal(no(URL_OK))).code).toBe('url');
		const yes = guardedFetch({
			fetch,
			resolveHost: publicDns,
			allowUrl: () => true,
		});
		expect((await refusal(yes('https://10.0.0.1/'))).code).toBe('url');
		expect(seen.calls).toHaveLength(0);
		await yes(URL_OK);
		expect(seen.calls).toHaveLength(1);
	});

	test('resolves the host and refuses a private answer, a mixed one, an empty one', async () => {
		const { fetch, seen } = fake(ok());
		const asked: string[] = [];
		const dns = (answer: string[]) => async (host: string) => {
			asked.push(host);
			return answer;
		};
		for (const answer of [
			['10.0.0.5'],
			['8.8.8.8', '10.0.0.5'],
			['::ffff:127.0.0.1'],
			[],
		]) {
			const guarded = guardedFetch({ fetch, resolveHost: dns(answer) });
			expect((await refusal(guarded(URL_OK))).code).toBe('address');
		}
		expect(asked).toEqual(Array(4).fill('idp.acme.test'));
		expect(seen.calls).toHaveLength(0);
	});

	test('resolves a trailing-dot host without the dot, and skips DNS for a public literal', async () => {
		const { fetch } = fake(ok());
		const asked: string[] = [];
		const guarded = guardedFetch({
			fetch,
			resolveHost: async (host) => {
				asked.push(host);
				return ['8.8.8.8'];
			},
		});
		await guarded('https://idp.acme.test./x');
		await guarded('https://8.8.8.8/x');
		expect(asked).toEqual(['idp.acme.test']);
	});

	test('a DNS failure is a refusal that maps to unreachable', async () => {
		const { fetch } = fake(ok());
		const guarded = guardedFetch({
			fetch,
			resolveHost: async () => {
				throw new Error('ENOTFOUND secret-host');
			},
		});
		const failure = await refusal(guarded(URL_OK));
		expect(failure.code).toBe('dns');
		expect(failure.message).not.toContain('secret-host');
	});
});
