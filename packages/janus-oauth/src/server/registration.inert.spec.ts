import { describe, expect, it } from 'bun:test';
import { refused, setup } from '../../test/flow';

describe('dynamic client registration: a grant_types list that could use no grant', () => {
	const body = {
		client_name: 'Tool',
		redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
	};

	it('refuses [] and [refresh_token] even with redirect URIs: invalid_client_metadata', async () => {
		const { oauth, store } = setup({ registration: { dynamic: 'open' } });
		for (const grant_types of [[], ['refresh_token']]) {
			expect(
				await refused(oauth.registerClient({ ...body, grant_types })),
			).toMatchObject({ code: 'invalid_client_metadata' });
		}
	});

	it('accepts the code grant with refresh_token, or alone', async () => {
		const { oauth, store } = setup({ registration: { dynamic: 'open' } });
		for (const grant_types of [
			['authorization_code'],
			['authorization_code', 'refresh_token'],
		]) {
			const answer = await oauth.registerClient({ ...body, grant_types });
			expect(answer.grant_types).toEqual(grant_types);
			expect((await store.findClient(answer.client_id))?.grantTypes).toEqual(
				grant_types as never,
			);
		}
	});
});
