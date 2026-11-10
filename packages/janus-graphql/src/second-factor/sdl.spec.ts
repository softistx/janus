import { describe, expect, it } from 'bun:test';
import { janusSecondFactorTypeDefs } from './sdl';

describe('janusSecondFactorTypeDefs', () => {
	it('is graphql/janus-second-factor.graphqls, byte for byte', async () => {
		const shipped = await Bun.file(
			new URL('../../graphql/janus-second-factor.graphqls', import.meta.url),
		).text();
		expect(janusSecondFactorTypeDefs).toBe(shipped);
	});
});
