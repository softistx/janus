import { describe, expect, it } from 'bun:test';
import { refused, setup } from '../../test/flow';

describe('dynamic registration of a client that requires DPoP-bound tokens', () => {
	const body = {
		client_name: 'Bound tool',
		redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
	};
	const open = () => setup({ registration: { dynamic: 'open' } });

	for (const flag of [true, false]) {
		it(`stores ${flag} and echoes it`, async () => {
			const { oauth, store } = open();
			const answer = await oauth.registerClient({
				...body,
				dpop_bound_access_tokens: flag,
			});
			expect(answer.dpop_bound_access_tokens).toBe(flag);
			expect(
				(await store.findClient(answer.client_id))?.dpopBoundAccessTokens,
			).toBe(flag);
		});
	}

	it('leaves the flag out when the request did not send it', async () => {
		const { oauth, store } = open();
		const answer = await oauth.registerClient(body);
		expect('dpop_bound_access_tokens' in answer).toBe(false);
		expect(
			(await store.findClient(answer.client_id))?.dpopBoundAccessTokens,
		).toBeUndefined();
	});

	it('refuses a flag that is not a boolean', async () => {
		const { oauth } = open();
		for (const value of ['true', 1, null, []]) {
			expect(
				await refused(
					oauth.registerClient({ ...body, dpop_bound_access_tokens: value }),
				),
			).toMatchObject({ code: 'invalid_client_metadata' });
		}
	});

	it('createClient stores the flag and refuses a non-boolean', async () => {
		const { oauth, store } = open();
		const created = await oauth.createClient({
			name: 'App',
			redirectUris: ['https://app.example.test/cb'],
			dpopBoundAccessTokens: true,
		});
		expect(
			(await store.findClient(created.client.id))?.dpopBoundAccessTokens,
		).toBe(true);
		await expect(
			oauth.createClient({
				name: 'App',
				redirectUris: ['https://app.example.test/cb'],
				dpopBoundAccessTokens: 'yes' as unknown as boolean,
			}),
		).rejects.toThrow(/dpopBoundAccessTokens must be a boolean/);
	});
});
