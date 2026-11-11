import { describe, expect, it } from 'bun:test';
import {
	ada,
	codeOf,
	otherResource,
	query,
	refused,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';

describe('defaultResource', () => {
	it('is refused without it: a request with no resource is invalid_target', async () => {
		const { oauth, ready } = setup();
		await ready;
		expect(
			await refused(oauth.authorize(query({ resource: undefined }))),
		).toMatchObject({ code: 'invalid_target' });
	});

	it('stands in for a missing resource at /authorize and at the token endpoint', async () => {
		const { oauth, auth, ready } = setup({ defaultResource: resource });
		await ready;
		const user = await auth.create(ada);
		const view = await oauth.authorize(query({ resource: undefined }));
		expect(view.resource).toBe(resource);
		const { redirectTo } = await oauth.approve(user, view.requestId);
		const tokens = await oauth.exchange(
			tokenRequest(codeOf(redirectTo), { resource: undefined }),
		);
		expect(tokens.access_token).toBeString();
	});

	it('never overrides a resource the client sent', async () => {
		const { oauth, auth, ready } = setup({ defaultResource: resource });
		await ready;
		const user = await auth.create(ada);
		const view = await oauth.authorize(
			query({ resource: otherResource, scope: 'read' }),
		);
		expect(view.resource).toBe(otherResource);
		const { redirectTo } = await oauth.approve(user, view.requestId);
		const code = codeOf(redirectTo);
		// the default is not the resource this code was issued for
		expect(
			await refused(
				oauth.exchange(tokenRequest(code, { resource: undefined })),
			),
		).toMatchObject({ code: 'invalid_grant' });
	});

	it('must be one of the resources, checked at wiring', () => {
		expect(() =>
			setup({ defaultResource: 'https://api.example.test/unknown' }),
		).toThrow(
			new TypeError(
				'createOAuthServer: defaultResource must be one of the resources',
			),
		);
	});
});
