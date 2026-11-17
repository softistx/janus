import { describe, expect, it } from 'bun:test';
import { clientId, query, refused } from '../../test/flow';
import {
	account,
	detailsSetup,
	payment,
	plainId,
	wire,
} from './authorization-details.fixtures';

const push = (details: string, extra = {}) =>
	query({ authorization_details: details, ...extra });

describe('pushed authorization requests with authorization_details', () => {
	it('stores the details, and /authorize shows them for the request_uri', async () => {
		const { oauth, store } = await detailsSetup({
			pushedAuthorizationRequests: {},
		});
		const pushed = await oauth.pushAuthorizationRequest(
			push(wire(payment, account)),
		);
		const view = await oauth.authorize({
			client_id: clientId,
			request_uri: pushed.requestUri,
		});
		expect(view.authorizationDetails).toEqual([payment, account]);
		expect(
			(await store.findAuthorizationRequest(view.requestId))
				?.authorizationDetails,
		).toEqual([payment, account]);
	});

	it('shows the pushed details, never ones added to the /authorize query', async () => {
		const { oauth } = await detailsSetup({ pushedAuthorizationRequests: {} });
		const pushed = await oauth.pushAuthorizationRequest(push(wire(payment)));
		const view = await oauth.authorize({
			client_id: clientId,
			request_uri: pushed.requestUri,
			authorization_details: wire(account),
		});
		expect(view.authorizationDetails).toEqual([payment]);
	});

	it('takes up to 8 KiB, where /authorize takes 4', async () => {
		const { oauth } = await detailsSetup({ pushedAuthorizationRequests: {} });
		const big = wire({ ...payment, note: 'x'.repeat(5000) });
		// The schema is strict, so the size passes the cap and fails the schema, not the length.
		expect(
			await refused(oauth.pushAuthorizationRequest(push(big))),
		).toMatchObject({
			message: expect.stringContaining('does not match its type'),
		});
		const huge = wire({ ...payment, note: 'x'.repeat(9000) });
		expect(
			await refused(oauth.pushAuthorizationRequest(push(huge))),
		).toMatchObject({
			message: 'authorization_details is longer than 8192 bytes',
		});
	});

	it('refuses as JSON, never redirected', async () => {
		const { oauth } = await detailsSetup({ pushedAuthorizationRequests: {} });
		const error = await refused(
			oauth.pushAuthorizationRequest(push(wire({ type: 'transfer' }))),
		);
		expect(error).toMatchObject({
			code: 'invalid_authorization_details',
			redirectTo: undefined,
		});
	});

	it('refuses a client that never opted in to the type', async () => {
		const { oauth } = await detailsSetup({ pushedAuthorizationRequests: {} });
		expect(
			await refused(
				oauth.pushAuthorizationRequest(
					push(wire(payment), { client_id: plainId }),
				),
			),
		).toMatchObject({
			code: 'invalid_authorization_details',
			message: 'authorization_details[0].type is not one this client may use',
		});
	});

	it('a push without scope is allowed when it carries details', async () => {
		const { oauth } = await detailsSetup(
			{ pushedAuthorizationRequests: {} },
			[],
		);
		await expect(
			oauth.pushAuthorizationRequest(push(wire(payment), { scope: undefined })),
		).resolves.toMatchObject({ expiresIn: expect.any(Number) });
	});
});
