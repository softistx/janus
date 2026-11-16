import { describe, expect, it } from 'bun:test';
import { clientId, tokenRequest } from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { dpopOf, dpopSetup } from './endpoint-proof.fixtures';

describe('token endpoint DPoP: a client without the refresh grant', () => {
	it('gets a DPoP-bound access token, no refresh_token and no refresh row', async () => {
		const env = await dpopSetup();
		const client = await env.store.findClient(clientId);
		if (client === null) throw new Error('the fixture client is missing');
		await env.store.upsertClient({
			...client,
			grantTypes: ['authorization_code'],
		});
		const inserted: unknown[] = [];
		const insert = env.store.insertRefreshToken.bind(env.store);
		env.store.insertRefreshToken = (record) => {
			inserted.push(record);
			return insert(record);
		};
		const answer = await env.oauth.exchange(
			tokenRequest(await env.newCode()),
			null,
			dpopOf(await env.key.sign()),
		);
		expect(answer.token_type).toBe('DPoP');
		expect('refresh_token' in answer).toBe(false);
		expect(
			(await env.store.findAccessToken(hashOAuthSecret(answer.access_token)))
				?.jkt,
		).toBe(env.key.jkt);
		expect(inserted).toHaveLength(0);
	});
});
