import { describe, expect, it } from 'bun:test';
import {
	ada,
	clientId,
	codeOf,
	query,
	refreshOf,
	refused,
	setup,
	tokenRequest,
} from '../../test/flow';
import type { OAuthClientGrantType } from '../store/types';
import { DEVICE_GRANT } from '../store/types';
import { refreshRequest } from './refresh.fixtures';

/** A server whose client has `grantTypes` changed by `regrant`, once a code (and its first tokens) exist. */
async function approvedCode() {
	const env = setup();
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo } = await env.oauth.approve(user, requestId);
	const client = await env.store.findClient(clientId);
	if (client === null) throw new Error('the fixture client is missing');
	const regrant = (grantTypes: readonly OAuthClientGrantType[] | undefined) =>
		env.store.upsertClient({
			...client,
			...(grantTypes === undefined ? {} : { grantTypes }),
		});
	return { ...env, code: codeOf(redirectTo), regrant };
}

describe('exchangeCode: the client grantTypes', () => {
	it('refuses with unauthorized_client a client that does not list authorization_code, and leaves the code unspent', async () => {
		const { oauth, code, regrant } = await approvedCode();
		await regrant([DEVICE_GRANT]);
		const error = await refused(oauth.exchangeCode(tokenRequest(code)));
		expect(error).toMatchObject({
			code: 'unauthorized_client',
			message: 'this client is not registered for the authorization code grant',
		});
		// Put the grant back: the same code still exchanges, so nothing was spent.
		await regrant(['authorization_code']);
		expect((await oauth.exchangeCode(tokenRequest(code))).token_type).toBe(
			'Bearer',
		);
	});

	it('refuses [] and [refresh_token] the same way', async () => {
		for (const grants of [[], ['refresh_token']] as const) {
			const { oauth, code, regrant } = await approvedCode();
			await regrant(grants);
			expect(
				await refused(oauth.exchangeCode(tokenRequest(code))),
			).toMatchObject({ code: 'unauthorized_client' });
		}
	});

	it('serves a client with no list, and one that lists the code grant alone', async () => {
		for (const grants of [undefined, ['authorization_code'] as const]) {
			const { oauth, code, regrant } = await approvedCode();
			await regrant(grants);
			expect((await oauth.exchangeCode(tokenRequest(code))).token_type).toBe(
				'Bearer',
			);
		}
	});
});

describe('exchangeRefreshToken: the client grantTypes', () => {
	async function opened() {
		const env = await approvedCode();
		const first = await env.oauth.exchangeCode(tokenRequest(env.code));
		return { ...env, first };
	}

	it('refuses with unauthorized_client a client that does not list refresh_token, and rotates nothing', async () => {
		const { oauth, first, regrant } = await opened();
		await regrant(['authorization_code']);
		const error = await refused(
			oauth.exchangeRefreshToken(refreshRequest(refreshOf(first))),
		);
		expect(error).toMatchObject({
			code: 'unauthorized_client',
			message: 'this client is not registered for the refresh token grant',
		});
		// Put the grant back: the same refresh token still rotates, so it was not spent.
		await regrant(['authorization_code', 'refresh_token']);
		const next = await oauth.exchangeRefreshToken(
			refreshRequest(refreshOf(first)),
		);
		expect(next.refresh_token).not.toBe(first.refresh_token);
	});

	it('serves a client with no list, and one that lists refresh_token without the code grant', async () => {
		for (const grants of [undefined, ['refresh_token'] as const]) {
			const { oauth, first, regrant } = await opened();
			await regrant(grants);
			expect(
				(await oauth.exchangeRefreshToken(refreshRequest(refreshOf(first))))
					.token_type,
			).toBe('Bearer');
		}
	});

	it('refuses an unknown or garbage refresh token the same way for a client that may not refresh: no oracle', async () => {
		const { oauth, regrant } = await opened();
		await regrant(['authorization_code']);
		for (const token of ['garbage', 'x'.repeat(64)]) {
			expect(
				await refused(oauth.exchangeRefreshToken(refreshRequest(token))),
			).toMatchObject({
				code: 'unauthorized_client',
				message: 'this client is not registered for the refresh token grant',
			});
		}
	});

	it('keeps invalid_grant for a client_id no client has', async () => {
		const { oauth, first } = await opened();
		const error = await refused(
			oauth.exchangeRefreshToken(
				refreshRequest(refreshOf(first), { client_id: 'nobody' }),
			),
		);
		expect(error).toMatchObject({ code: 'invalid_grant' });
	});
});
