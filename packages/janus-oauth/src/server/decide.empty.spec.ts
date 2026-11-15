import { describe, expect, it } from 'bun:test';
import { bearer, query, refused, resource } from '../../test/flow';
import { opened, refreshRequest } from './refresh.fixtures';

describe('an empty consent', () => {
	it('is refused, leaves the request pending, and keeps the standing grant and its tokens', async () => {
		const { oauth, store, user, grantId, first } = await opened();
		const { requestId } = await oauth.authorize(query());

		expect(
			await refused(oauth.approve(user, requestId, { scopes: [] })),
		).toMatchObject({ code: 'invalid_scope' });

		// Nothing was decided: the request can still be approved or denied.
		expect(await oauth.request(requestId)).not.toBeNull();
		expect((await store.findGrant(grantId))?.revokedAt).toBeNull();
		expect(
			await oauth.authenticate(bearer(first.access_token), { resource }),
		).not.toBeNull();
		// The earlier refresh token still rotates.
		const refreshed = await oauth.exchange(refreshRequest(first.refresh_token));
		expect(refreshed.scope).toBe('read write');
		await oauth.approve(user, requestId);
	});
});
