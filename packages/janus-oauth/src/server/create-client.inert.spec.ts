import { describe, expect, it } from 'bun:test';
import { setup } from '../../test/flow';

describe('createClient: a grantTypes list that could use no grant', () => {
	it('refuses [] and [refresh_token], redirect URIs or not, with a TypeError', async () => {
		const { oauth } = setup();
		for (const grantTypes of [[], ['refresh_token']] as const) {
			for (const redirectUris of [[], ['https://tv.example.test/cb']]) {
				const error = await oauth
					.createClient({ name: 'TV', redirectUris, grantTypes })
					.then(
						() => undefined,
						(caught: unknown) => caught,
					);
				expect(error).toBeInstanceOf(TypeError);
				expect((error as Error).message).toContain(
					'createClient: grantTypes must hold authorization_code or',
				);
			}
		}
	});

	it('accepts a list with the code grant or the device grant, refresh_token or not', async () => {
		const { oauth, store } = setup();
		const device = 'urn:ietf:params:oauth:grant-type:device_code';
		for (const grantTypes of [
			['authorization_code'],
			['authorization_code', 'refresh_token'],
			[device],
			[device, 'refresh_token'],
		] as const) {
			const created = await oauth.createClient({
				name: 'TV',
				redirectUris: (grantTypes as readonly string[]).includes(
					'authorization_code',
				)
					? ['https://tv.example.test/cb']
					: [],
				grantTypes,
			});
			expect((await store.findClient(created.client.id))?.grantTypes).toEqual(
				grantTypes,
			);
		}
	});

	it('still names a value outside the grant types before judging the list', async () => {
		const { oauth } = setup();
		const error = await oauth
			.createClient({
				name: 'TV',
				redirectUris: ['https://tv.example.test/cb'],
				grantTypes: ['bogus'] as never,
			})
			.then(
				() => undefined,
				(caught: unknown) => caught,
			);
		expect((error as Error).message).toContain('grantTypes may only hold');
	});
});
