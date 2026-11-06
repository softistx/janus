import { describe, expect, it } from 'bun:test';
import { query, refused, setup } from '../../test/flow';
import {
	callback,
	clientDocument,
	clientUrl,
	transport,
	withDocuments,
} from './registration.fixtures';

describe('Client ID Metadata Documents', () => {
	describe('cache', () => {
		it('serves the stored client until its lifetime ends, then fetches again', async () => {
			const t = transport(
				() =>
					new Response(JSON.stringify(clientDocument), {
						headers: {
							'content-type': 'application/json',
							'cache-control': 'max-age=60',
						},
					}),
			);
			const { oauth, clock } = setup({ registration: withDocuments(t) });
			const ask = () =>
				oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				);
			await ask();
			clock.advance(59_000);
			await ask();
			expect(t.calls).toHaveLength(1);
			clock.advance(1_000);
			await ask();
			expect(t.calls).toHaveLength(2);
		});

		it('fetches every time for no-store', async () => {
			const t = transport(
				() =>
					new Response(JSON.stringify(clientDocument), {
						headers: {
							'content-type': 'application/json',
							'cache-control': 'no-store',
						},
					}),
			);
			const { oauth } = setup({ registration: withDocuments(t) });
			await oauth.authorize(
				query({ client_id: clientUrl, redirect_uri: callback }),
			);
			await oauth.authorize(
				query({ client_id: clientUrl, redirect_uri: callback }),
			);
			expect(t.calls).toHaveLength(2);
		});

		it('picks up a changed document, and a withdrawn redirect URI', async () => {
			let current: unknown = clientDocument;
			const t = transport(
				() =>
					new Response(JSON.stringify(current), {
						headers: {
							'content-type': 'application/json',
							'cache-control': 'max-age=1',
						},
					}),
			);
			const { oauth, clock } = setup({ registration: withDocuments(t) });
			await oauth.authorize(
				query({ client_id: clientUrl, redirect_uri: callback }),
			);
			current = {
				...clientDocument,
				client_name: 'Renamed',
				redirect_uris: ['https://app.example/new'],
			};
			clock.advance(1_000);
			expect(
				(
					await oauth.authorize(
						query({
							client_id: clientUrl,
							redirect_uri: 'https://app.example/new',
						}),
					)
				).client.name,
			).toBe('Renamed');
			clock.advance(1_000);
			expect(
				await refused(
					oauth.authorize(
						query({ client_id: clientUrl, redirect_uri: callback }),
					),
				),
			).toMatchObject({ code: 'invalid_request' });
		});

		it('does not serve a stale client when the refetch fails', async () => {
			let ok = true;
			const t = transport(() =>
				ok
					? new Response(JSON.stringify(clientDocument), {
							headers: {
								'content-type': 'application/json',
								'cache-control': 'max-age=1',
							},
						})
					: new Response('down', { status: 503 }),
			);
			const { oauth, clock } = setup({ registration: withDocuments(t) });
			await oauth.authorize(
				query({ client_id: clientUrl, redirect_uri: callback }),
			);
			ok = false;
			clock.advance(1_000);
			expect(
				await refused(
					oauth.authorize(
						query({ client_id: clientUrl, redirect_uri: callback }),
					),
				),
			).toMatchObject({ code: 'invalid_client' });
		});
	});
});
