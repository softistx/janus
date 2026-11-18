import { describe, expect, it } from 'bun:test';
import { query, refused, setup } from '../../test/flow';
import { parSetup, pushBody } from './par.fixtures';

const hints = {
	acr_values: 'urn:example:mfa urn:example:pwd urn:example:mfa',
	max_age: '300',
	prompt: 'login consent',
	login_hint: 'ada@example.test',
};

const expected = {
	acrValues: ['urn:example:mfa', 'urn:example:pwd'],
	maxAge: 300,
	prompt: ['login', 'consent'],
	loginHint: 'ada@example.test',
};

describe('authentication hints on the pending request', () => {
	it('keeps them from /authorize and answers them in the view and on request()', async () => {
		const { oauth, ready } = setup();
		await ready;
		const view = await oauth.authorize(query(hints));
		expect(view).toMatchObject(expected);
		expect(await oauth.request(view.requestId)).toMatchObject(expected);
	});

	it('keeps them from /par through the redemption', async () => {
		const { oauth } = await parSetup();
		const { requestUri } = await oauth.pushAuthorizationRequest(
			pushBody(hints),
		);
		const view = await oauth.authorize({
			client_id: 'client-1',
			request_uri: requestUri,
		});
		expect(view).toMatchObject(expected);
		expect(await oauth.request(view.requestId)).toMatchObject(expected);
	});

	it('answers empty values when the request sent none', async () => {
		const { oauth, ready } = setup();
		await ready;
		const view = await oauth.authorize(query());
		expect(view).toMatchObject({
			acrValues: [],
			maxAge: null,
			prompt: [],
			loginHint: null,
		});
	});

	it('accepts max_age=0', async () => {
		const { oauth, ready } = setup();
		await ready;
		const view = await oauth.authorize(query({ max_age: '0' }));
		expect(view.maxAge).toBe(0);
	});

	it('refuses a bad max_age, an unknown prompt, none combined, and over-long values', async () => {
		const { oauth, ready } = setup();
		await ready;
		const long = 'x'.repeat(1025);
		for (const bad of [
			{ max_age: '-1' },
			{ max_age: '1.5' },
			{ max_age: 'soon' },
			{ max_age: '99999999999' },
			{ prompt: 'sometimes' },
			{ prompt: 'none login' },
			{ login_hint: long },
			{ acr_values: long },
		]) {
			expect(await refused(oauth.authorize(query(bad)))).toMatchObject({
				code: 'invalid_request',
			});
		}
	});

	it('refuses a bad value at /par as a plain error', async () => {
		const { oauth } = await parSetup();
		expect(
			await refused(
				oauth.pushAuthorizationRequest(pushBody({ max_age: '-1' })),
			),
		).toMatchObject({ code: 'invalid_request', redirectTo: undefined });
	});
});
