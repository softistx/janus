import { describe, expect, it } from 'bun:test';
import { query } from '../../test/flow';
import { at, hosts, wire } from './issuers.fixtures';

describe('createOAuthIssuers: instrument', () => {
	it('wraps each built server once, with its resolved issuer, and serverFor answers the wrapped one', async () => {
		const seen: string[] = [];
		const env = wire({
			instrument: (server, resolved) => {
				seen.push(resolved.issuer);
				return {
					...server,
					authorize: (params) => {
						seen.push(`authorize@${server.issuer}`);
						return server.authorize(params);
					},
				};
			},
		});
		const a = await env.issuers.serverFor(at(hosts.a));
		await env.issuers.serverFor(at(hosts.a));
		await env.issuers.serverFor(at(hosts.b));
		await a?.authorize(query());
		expect(seen).toEqual([
			'https://a.example.test',
			'https://b.example.test',
			'authorize@https://a.example.test',
		]);
	});

	it('is a no-op when omitted', async () => {
		const env = wire();
		expect(await env.issuers.serverFor(at(hosts.a))).not.toBeNull();
	});

	it('refuses a wrapper that answers another issuer', async () => {
		const env = wire({
			instrument: (server) => ({
				...server,
				issuer: 'https://other.example.test',
			}),
		});
		await expect(env.issuers.serverFor(at(hosts.a))).rejects.toThrow(
			'instrument must answer a server of the resolved issuer',
		);
	});
});
