import { describe, expect, it } from 'bun:test';
import { clientId, refused, setup } from '../../test/flow';

const callback = 'https://app.example.test/callback';
const uri = 'https://app.example.test/backchannel';

const rejected = (promise: Promise<unknown>) =>
	promise.then(
		() => null,
		(error: unknown) => error,
	);

describe('backchannel_logout_uri', () => {
	it('createClient stores both members and client() answers them', async () => {
		const { oauth, store } = setup();
		const created = await oauth.createClient({
			name: 'App',
			redirectUris: [callback],
			backchannelLogoutUri: uri,
			backchannelLogoutSessionRequired: true,
		});
		const stored = await store.findClient(created.client.id);
		expect(stored?.backchannelLogoutUri).toBe(uri);
		expect(stored?.backchannelLogoutSessionRequired).toBe(true);
		expect(await oauth.client(created.client.id)).toMatchObject({
			backchannelLogoutUri: uri,
			backchannelLogoutSessionRequired: true,
		});
	});

	it('session_required defaults to false, and a client without a URI answers neither member', async () => {
		const { oauth, ready } = setup();
		await ready;
		const created = await oauth.createClient({
			name: 'App',
			redirectUris: [callback],
			backchannelLogoutUri: uri,
		});
		expect(created.client.backchannelLogoutSessionRequired).toBe(false);
		const plain = await oauth.client(clientId);
		expect(plain && 'backchannelLogoutUri' in plain).toBe(false);
		expect(plain && 'backchannelLogoutSessionRequired' in plain).toBe(false);
	});

	it('createClient refuses an http, fragment, credential, relative or non-string URI, and a flag without a URI', async () => {
		const { oauth } = setup();
		const bad = (extra: Record<string, unknown>) =>
			rejected(
				oauth.createClient({
					name: 'App',
					redirectUris: [callback],
					...extra,
				} as never),
			);
		for (const backchannelLogoutUri of [
			'http://app.example.test/bc',
			`${uri}#frag`,
			'https://user:pass@app.example.test/bc',
			'/bc',
			42,
		]) {
			expect(await bad({ backchannelLogoutUri })).toBeInstanceOf(TypeError);
		}
		expect(
			await bad({
				backchannelLogoutUri: uri,
				backchannelLogoutSessionRequired: 'yes',
			}),
		).toBeInstanceOf(TypeError);
		expect(
			await bad({ backchannelLogoutSessionRequired: true }),
		).toBeInstanceOf(TypeError);
	});

	describe('dynamic registration', () => {
		const body = {
			client_name: 'Web app',
			redirect_uris: [callback],
			backchannel_logout_uri: uri,
			backchannel_logout_session_required: true,
		};

		it('stores and echoes both members', async () => {
			const { oauth, store } = setup({ registration: { dynamic: 'open' } });
			const registered = await oauth.registerClient(body);
			expect(registered.backchannel_logout_uri).toBe(uri);
			expect(registered.backchannel_logout_session_required).toBe(true);
			expect(await store.findClient(registered.client_id)).toMatchObject({
				backchannelLogoutUri: uri,
				backchannelLogoutSessionRequired: true,
			});
		});

		it('says nothing when the request sent none', async () => {
			const { oauth } = setup({ registration: { dynamic: 'open' } });
			const registered = await oauth.registerClient({
				client_name: 'Plain',
				redirect_uris: [callback],
			});
			expect('backchannel_logout_uri' in registered).toBe(false);
			expect('backchannel_logout_session_required' in registered).toBe(false);
		});

		it('refuses a bad URI, a bad flag and a flag without a URI', async () => {
			const open = setup({ registration: { dynamic: 'open' } });
			for (const extra of [
				{ backchannel_logout_uri: 'http://app.example.test/bc' },
				{ backchannel_logout_uri: `${uri}#x` },
				{ backchannel_logout_uri: ['https://app.example.test/bc'] },
				{ backchannel_logout_session_required: 'true' },
				{ backchannel_logout_uri: undefined },
			]) {
				expect(
					await refused(open.oauth.registerClient({ ...body, ...extra })),
				).toMatchObject({ code: 'invalid_client_metadata' });
			}
		});

		it('a restricted policy accepts only an origin of a URI it lists', async () => {
			const restricted = setup({
				registration: { dynamic: { redirectUris: [callback] } },
			});
			expect(
				await refused(
					restricted.oauth.registerClient({
						...body,
						backchannel_logout_uri: 'https://elsewhere.example.test/bc',
					}),
				),
			).toMatchObject({ code: 'invalid_client_metadata' });
			await expect(
				restricted.oauth.registerClient(body),
			).resolves.toMatchObject({ backchannel_logout_uri: uri });
		});
	});
});
