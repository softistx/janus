import { describe, expect, it } from 'bun:test';
import {
	bearer,
	codeOf,
	query,
	refused,
	resource,
	tokenRequest,
} from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import { opened, refreshRequest } from './refresh.fixtures';

describe('refresh_token grant', () => {
	describe('scope narrowing', () => {
		it('narrows the access token only; the new refresh token keeps the scopes it replaces; asking for more is invalid_scope', async () => {
			const { oauth, store, first } = await opened();
			expect(
				await refused(
					oauth.exchange(
						refreshRequest(first.refresh_token, { scope: 'admin' }),
					),
				),
			).toMatchObject({ code: 'invalid_scope' });
			const narrow = await oauth.exchange(
				refreshRequest(first.refresh_token, { scope: 'read' }),
			);
			expect(narrow.scope).toBe('read');
			expect(
				(await store.findAccessToken(hashOAuthSecret(narrow.access_token)))
					?.scopes,
			).toEqual(['read']);
			expect(
				(await store.findRefreshToken(hashOAuthSecret(narrow.refresh_token)))
					?.scopes,
			).toEqual(['read', 'write']);
			const wide = await oauth.exchange(
				refreshRequest(narrow.refresh_token, { scope: 'read write' }),
			);
			expect(wide.scope).toBe('read write');
		});
	});

	describe('a narrower re-consent', () => {
		it('revokes the broader tokens, and refresh and authenticate never answer the dropped scope', async () => {
			const { oauth, user, first } = await opened();
			const { requestId } = await oauth.authorize(query());
			const { redirectTo } = await oauth.approve(user, requestId, {
				scopes: ['read'],
			});
			// The sweep: the broader pair no longer works.
			expect(
				await refused(oauth.exchange(refreshRequest(first.refresh_token))),
			).toMatchObject({ code: 'invalid_grant' });
			expect(
				await oauth.authenticate(bearer(first.access_token), { resource }),
			).toBeNull();
			const second = await oauth.exchangeCode(tokenRequest(codeOf(redirectTo)));
			expect(second.scope).toBe('read');
			const refreshed = await oauth.exchange(
				refreshRequest(second.refresh_token),
			);
			expect(refreshed.scope).toBe('read');
		});

		it('refresh and authenticate intersect with the grant when tokens outlive a shrink', async () => {
			const { oauth, store, grantId, first } = await opened();
			// A shrink that swept nothing (a racing pair): the grant alone narrows.
			const grant = await store.findGrant(grantId);
			await store.upsertGrant({
				...(grant as NonNullable<typeof grant>),
				scopes: ['read'],
			});
			expect(
				(await oauth.authenticate(bearer(first.access_token), { resource }))
					?.scopes,
			).toEqual(['read']);
			const refreshed = await oauth.exchange(
				refreshRequest(first.refresh_token),
			);
			expect(refreshed.scope).toBe('read');
			expect(
				await refused(
					oauth.exchange(
						refreshRequest(refreshed.refresh_token, { scope: 'write' }),
					),
				),
			).toMatchObject({ code: 'invalid_scope' });
		});
	});

	describe('exchange', () => {
		it('dispatches on grant_type and refuses the others', async () => {
			const { oauth } = await opened();
			expect(
				await refused(oauth.exchange({ grant_type: 'password' })),
			).toMatchObject({ code: 'unsupported_grant_type' });
			expect(await refused(oauth.exchange({}))).toMatchObject({
				code: 'invalid_request',
			});
		});
	});
});
