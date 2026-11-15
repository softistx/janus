import { describe, expect, it } from 'bun:test';
import { query, refused } from '../../test/flow';
import { parSetup } from './par.fixtures';
import {
	callback,
	clientUrl,
	transport,
	withDocuments,
} from './registration.fixtures';

describe('a metadata-document client at /par', () => {
	const body = () => query({ client_id: clientUrl, redirect_uri: callback });

	it('pushes and then redeems like any public client', async () => {
		const t = transport();
		const { oauth } = await parSetup({ registration: withDocuments(t) });
		const { requestUri } = await oauth.pushAuthorizationRequest(body());
		const view = await oauth.authorize({
			client_id: clientUrl,
			request_uri: requestUri,
		});
		expect(view.client.id).toBe(clientUrl);
		expect(view.redirectUri).toBe(callback);
	});

	it('is an unknown client when documents are off', async () => {
		const { oauth } = await parSetup();
		expect(await refused(oauth.pushAuthorizationRequest(body()))).toMatchObject(
			{ code: 'invalid_client' },
		);
	});
});
