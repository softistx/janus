import { describe, expect, it } from 'bun:test';
import { apiKeysTypeDefs } from './index';

describe('apiKeysTypeDefs', () => {
	it('is graphql/janus-api-keys.graphqls, byte for byte', async () => {
		const shipped = await Bun.file(
			new URL('../../graphql/janus-api-keys.graphqls', import.meta.url),
		).text();
		expect(apiKeysTypeDefs).toBe(shipped);
	});
});
