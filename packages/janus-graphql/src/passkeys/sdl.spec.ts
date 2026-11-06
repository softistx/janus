import { describe, expect, it } from 'bun:test';
import { janusPasskeyTypeDefs } from './sdl';

describe('janusPasskeyTypeDefs', () => {
	it('is graphql/janus-passkeys.graphqls, byte for byte', async () => {
		const shipped = await Bun.file(
			new URL('../../graphql/janus-passkeys.graphqls', import.meta.url),
		).text();
		expect(janusPasskeyTypeDefs).toBe(shipped);
	});
});
