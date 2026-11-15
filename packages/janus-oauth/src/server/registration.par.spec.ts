import { describe, expect, it } from 'bun:test';
import { refused, setup } from '../../test/flow';

describe('dynamic registration of a client that requires pushed requests', () => {
	const body = {
		client_name: 'Strict tool',
		redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
	};
	const open = () => setup({ registration: { dynamic: 'open' } });

	it('stores the flag and echoes it', async () => {
		const { oauth, store } = open();
		const answer = await oauth.registerClient({
			...body,
			require_pushed_authorization_requests: true,
		});
		expect(answer.require_pushed_authorization_requests).toBe(true);
		expect(
			(await store.findClient(answer.client_id))
				?.requirePushedAuthorizationRequests,
		).toBe(true);
	});

	it('keeps false as false', async () => {
		const { oauth, store } = open();
		const answer = await oauth.registerClient({
			...body,
			require_pushed_authorization_requests: false,
		});
		expect(answer.require_pushed_authorization_requests).toBe(false);
		expect(
			(await store.findClient(answer.client_id))
				?.requirePushedAuthorizationRequests,
		).toBe(false);
	});

	it('leaves the flag out when the request did not send it', async () => {
		const { oauth, store } = open();
		const answer = await oauth.registerClient(body);
		expect('require_pushed_authorization_requests' in answer).toBe(false);
		expect(
			(await store.findClient(answer.client_id))
				?.requirePushedAuthorizationRequests,
		).toBeUndefined();
	});

	it('refuses a flag that is not a boolean', async () => {
		const { oauth } = open();
		for (const value of ['true', 1, null, []]) {
			expect(
				await refused(
					oauth.registerClient({
						...body,
						require_pushed_authorization_requests: value,
					}),
				),
			).toMatchObject({ code: 'invalid_client_metadata' });
		}
	});
});
