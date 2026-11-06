import { describe, expect, it } from 'bun:test';
import { query, refused, setup } from '../../test/flow';
import { publicHost } from '../../test/resolve';
import { ClientMetadataError } from '../registration/metadata';
import type { OAuthError } from './errors';
import {
	callback,
	clientDocument,
	clientUrl,
	transport,
	withDocuments,
} from './registration.fixtures';

describe('Client ID Metadata Documents', () => {
	describe('a document that cannot be used', () => {
		it('is invalid_client with a generic message, the reason kept as the cause', async () => {
			const t = transport(
				() =>
					new Response(
						JSON.stringify({
							...clientDocument,
							client_id: 'https://evil.example/x',
						}),
						{ headers: { 'content-type': 'application/json' } },
					),
			);
			const { oauth } = setup({ registration: withDocuments(t) });
			const error = (await refused(
				oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				),
			)) as OAuthError;
			expect(error).toMatchObject({ code: 'invalid_client', status: 401 });
			expect(error.redirectTo).toBeUndefined();
			expect(error.message).not.toContain('evil.example');
			expect(error.cause).toBeInstanceOf(ClientMetadataError);
			expect((error.cause as ClientMetadataError).reason).toBe(
				'client_id_mismatch',
			);
		});

		it('says the same whether the host is private, down or lying', async () => {
			const messages = new Set<string>();
			for (const options of [
				{ resolve: async () => ['10.0.0.1'] },
				{
					resolve: async () => {
						throw new Error('ENOTFOUND');
					},
				},
				{
					resolve: publicHost,
					fetch: async () => new Response('x', { status: 500 }),
				},
			]) {
				const { oauth } = setup({
					registration: {
						metadataDocuments: { fetch: transport().fetch, ...options },
					},
				});
				const error = (await refused(
					oauth.authorize(
						query({ client_id: clientUrl, redirect_uri: callback }),
					),
				)) as OAuthError;
				messages.add(error.message);
			}
			expect(messages.size).toBe(1);
		});

		it('never reaches the network for a private literal', async () => {
			const t = transport();
			const { oauth } = setup({ registration: withDocuments(t) });
			for (const id of [
				'https://127.0.0.1/c.json',
				'https://[::1]/c.json',
				'https://169.254.169.254/c.json',
			]) {
				expect(
					await refused(
						oauth.authorize(query({ client_id: id, redirect_uri: callback })),
					),
				).toMatchObject({ code: 'invalid_client' });
			}
			expect(t.calls).toHaveLength(0);
		});

		it('is not stored', async () => {
			const t = transport(
				() =>
					new Response('{}', {
						headers: { 'content-type': 'application/json' },
					}),
			);
			const { oauth, store } = setup({ registration: withDocuments(t) });
			await refused(
				oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				),
			);
			expect(await store.findClient(clientUrl)).toBeNull();
		});
	});

	it('honour the host allow-list', async () => {
		const t = transport();
		const { oauth } = setup({
			registration: {
				metadataDocuments: {
					fetch: t.fetch,
					resolve: publicHost,
					allowHosts: ['claude.ai'],
				},
			},
		});
		expect(
			await refused(
				oauth.authorize(
					query({ client_id: clientUrl, redirect_uri: callback }),
				),
			),
		).toMatchObject({ code: 'invalid_client' });
		expect(t.calls).toHaveLength(0);
	});
});
