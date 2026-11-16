import { describe, expect, it } from 'bun:test';
import { bearer, refused, resource, setup } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import type { OAuthAccessTokenRecord } from '../../store/types';
import { exchangerId, policyOption, withExchanger } from './grant.fixtures';

/** Collects the access tokens the store is given, to look at them once revoked. */
function watchInserts(env: { store: ReturnType<typeof setup>['store'] }) {
	const inserted: OAuthAccessTokenRecord[] = [];
	const original = env.store.insertAccessToken.bind(env.store);
	env.store.insertAccessToken = (record) => {
		inserted.push(record);
		return original(record);
	};
	return inserted;
}

async function wire(policy = policyOption()) {
	const env = await withExchanger(setup({ tokenExchange: policy }));
	const record = (token: string) =>
		env.store.findAccessToken(hashOAuthSecret(token));
	return { ...env, record };
}

describe('the token exchange grant: what closes an exchanged token', () => {
	it("is closed by the exchanging client's revocation, through authenticate", async () => {
		const env = await wire();
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		const caller = bearer(answer.access_token);
		expect(await env.oauth.authenticate(caller, { resource })).not.toBeNull();
		await env.oauth.grants.revokeForClient(exchangerId);
		expect(await env.oauth.authenticate(caller, { resource })).toBeNull();
		// The subject token, under the public client's grant, is untouched.
		expect(
			await env.oauth.authenticate(bearer(token), { resource }),
		).not.toBeNull();
	});

	it('is invalid_grant when the exchanging client is revoked mid-exchange, and the stored token is revoked', async () => {
		const env = await withExchanger(
			setup({
				tokenExchange: {
					policy: async () => {
						// The client loses the grant between its check and the insert.
						const client = await env.store.findClient(exchangerId);
						await env.store.upsertClient({
							...(client as NonNullable<typeof client>),
							grantTypes: [],
						});
						return { mode: 'delegation' as const };
					},
				},
			}),
		);
		const { token } = await env.issue();
		const inserted = watchInserts(env);
		const error = await refused(env.exchange(token));
		expect(error).toMatchObject({ code: 'invalid_grant' });
		expect((error as Error).message).toBe(
			'the exchanging client was deleted or lost the token exchange grant',
		);
		expect(inserted).toHaveLength(1);
		const stored = await env.store.findAccessToken(
			(inserted[0] as OAuthAccessTokenRecord).tokenHash,
		);
		expect(stored?.revokedAt).not.toBeNull();
	});

	it('is invalid_grant when the exchanging client is deleted mid-exchange', async () => {
		const env = await withExchanger(
			setup({
				tokenExchange: {
					policy: async () => {
						await env.store.deleteClient(exchangerId);
						return { mode: 'delegation' as const };
					},
				},
			}),
		);
		const { token } = await env.issue();
		const inserted = watchInserts(env);
		const error = await refused(env.exchange(token));
		expect(error).toMatchObject({ code: 'invalid_grant' });
		expect(inserted).toHaveLength(1);
		const stored = await env.store.findAccessToken(
			(inserted[0] as OAuthAccessTokenRecord).tokenHash,
		);
		expect(stored?.revokedAt).not.toBeNull();
	});

	it('is refused for a deactivated subject user, and the minted token stops with the user', async () => {
		const env = await wire();
		const { token } = await env.issue();
		const answer = await env.exchange(token);
		await env.auth.setActive(env.owner, false);
		expect(
			await env.oauth.authenticate(bearer(answer.access_token), { resource }),
		).toBeNull();
		const error = await refused(env.exchange(token));
		expect(error).toMatchObject({ code: 'invalid_grant' });
	});
});
