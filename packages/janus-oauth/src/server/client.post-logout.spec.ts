import { describe, expect, it } from 'bun:test';
import { clientId, refused, setup } from '../../test/flow';
import { OAuthError } from './errors';

const callback = 'https://app.example.test/callback';
const after = 'https://app.example.test/signed-out';

describe('post_logout_redirect_uris', () => {
	it('createClient stores them, de-duplicated, and client() answers them', async () => {
		const { oauth, store } = setup();
		const created = await oauth.createClient({
			name: 'App',
			redirectUris: [callback],
			postLogoutRedirectUris: [after, after],
		});
		expect(
			(await store.findClient(created.client.id))?.postLogoutRedirectUris,
		).toEqual([after]);
		expect(created.client.postLogoutRedirectUris).toEqual([after]);
		expect(
			(await oauth.client(created.client.id))?.postLogoutRedirectUris,
		).toEqual([after]);
	});

	it('client() answers [] for a client without any, and null for an unknown one', async () => {
		const { oauth, ready } = setup();
		await ready;
		expect((await oauth.client(clientId))?.postLogoutRedirectUris).toEqual([]);
		expect(await oauth.client('nobody')).toBeNull();
	});

	it('createClient refuses a URI the redirect rules refuse, and more than ten', async () => {
		const { oauth } = setup();
		const bad = (postLogoutRedirectUris: string[]) =>
			oauth
				.createClient({
					name: 'App',
					redirectUris: [callback],
					postLogoutRedirectUris,
				})
				.then(
					() => null,
					(error: unknown) => error,
				);
		expect(await bad(['http://app.example.test/out'])).toBeInstanceOf(
			TypeError,
		);
		expect(await bad([`${after}#frag`])).toBeInstanceOf(TypeError);
		const many = Array.from({ length: 11 }, (_, i) => `${after}/${i}`);
		expect(await bad(many)).toBeInstanceOf(TypeError);
	});

	describe('dynamic registration', () => {
		const body = {
			client_name: 'Native tool',
			redirect_uris: [callback],
			post_logout_redirect_uris: [after],
		};

		it('stores and echoes them', async () => {
			const { oauth, store } = setup({ registration: { dynamic: 'open' } });
			const registered = await oauth.registerClient(body);
			expect(registered.post_logout_redirect_uris).toEqual([after]);
			expect(
				(await store.findClient(registered.client_id))?.postLogoutRedirectUris,
			).toEqual([after]);
		});

		it('says nothing when the request sent none', async () => {
			const { oauth } = setup({ registration: { dynamic: 'open' } });
			const registered = await oauth.registerClient({
				client_name: 'Plain',
				redirect_uris: [callback],
			});
			expect('post_logout_redirect_uris' in registered).toBe(false);
		});

		it('refuses a bad URI, a non-list, and a URI the restricted policy does not list', async () => {
			const open = setup({ registration: { dynamic: 'open' } });
			for (const post_logout_redirect_uris of [
				['ftp://app.example.test/out'],
				'https://app.example.test/out',
			]) {
				expect(
					await refused(
						open.oauth.registerClient({ ...body, post_logout_redirect_uris }),
					),
				).toMatchObject({ code: 'invalid_client_metadata' });
			}
			const restricted = setup({
				registration: { dynamic: { redirectUris: [callback] } },
			});
			const error = await refused(restricted.oauth.registerClient(body));
			expect(error).toBeInstanceOf(OAuthError);
			expect(error).toMatchObject({ code: 'invalid_client_metadata' });
			await expect(
				restricted.oauth.registerClient({
					...body,
					post_logout_redirect_uris: [callback],
				}),
			).resolves.toMatchObject({ post_logout_redirect_uris: [callback] });
		});
	});
});
