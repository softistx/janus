import { describe, expect, it } from 'bun:test';
import { janusSocialTypeDefs } from './sdl';

describe('janusSocialTypeDefs', () => {
	it('is graphql/janus-social.graphqls, byte for byte', async () => {
		const shipped = await Bun.file(
			new URL('../../graphql/janus-social.graphqls', import.meta.url),
		).text();
		expect(janusSocialTypeDefs).toBe(shipped);
	});
});
