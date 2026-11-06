import { describe, expect, it } from 'bun:test';
import { createClientMetadataFetcher } from './metadata';
import { clientId, document, fetcher, json, now } from './metadata.fixtures';

describe('the metadata document fetcher', () => {
	describe('the cache lifetime', () => {
		const expiry = async (headers: Record<string, string>) =>
			(
				await fetcher(() =>
					json(document(), {
						headers: { 'content-type': 'application/json', ...headers },
					}),
				).fetch(clientId, now)
			).expiresAt;

		it('follows Cache-Control: max-age', async () => {
			expect(await expiry({ 'cache-control': 'max-age=300' })).toEqual(
				new Date(now.getTime() + 300_000),
			);
		});
		it('is immediate for no-store', async () => {
			expect(await expiry({ 'cache-control': 'no-store' })).toEqual(now);
		});
		it('is capped at 24 hours, and the cap and default are options', async () => {
			expect(await expiry({ 'cache-control': 'max-age=9999999' })).toEqual(
				new Date(now.getTime() + 86_400_000),
			);
			const short = fetcher(() => json(document()), {
				defaultTtl: '5m',
				maxTtl: '10m',
			});
			expect((await short.fetch(clientId, now)).expiresAt).toEqual(
				new Date(now.getTime() + 300_000),
			);
		});
	});

	it('refuses bad options at wiring time', () => {
		expect(() => createClientMetadataFetcher({ timeoutMs: 0 })).toThrow(
			TypeError,
		);
		expect(() => createClientMetadataFetcher({ maxBytes: -1 })).toThrow(
			TypeError,
		);
		expect(() =>
			createClientMetadataFetcher({ defaultTtl: 'soon' as '1h' }),
		).toThrow(TypeError);
	});
});
