import { describe, expect, test } from 'bun:test';
import { decodeJwt, jwtVerify } from 'jose';
import { ready } from '../../test/backchannel';
import {
	authorizationCodeFlow,
	bearer,
	clientId,
	localJwks,
} from '../../test/flow';

describe('the sid of the ID Token and of the logout token', () => {
	test('approve(authenticated) gives an ID Token whose sid is the one backchannelLogout({ sid }) delivers', async () => {
		const env = await ready([200], {
			backchannelLogoutUri: 'https://client.example.test/backchannel',
			backchannelLogoutSessionRequired: true,
		});
		const { token } = await env.auth.signInProven(env.user.id);
		const current = await env.auth.authenticate(bearer(token));
		if (current === null) throw new Error('no session');
		const response = await authorizationCodeFlow(
			{ ...env, user: current as never },
			{},
			{},
		);
		const tokens = (await response.json()) as Record<string, string>;
		const jwks = await localJwks(env.oauth);
		const { payload } = await jwtVerify(tokens['id_token'] ?? '', jwks, {
			audience: clientId,
		});
		expect(payload['sid']).toBe(current.session.id);

		const [result] = await env.oidc.backchannelLogout(env.oauth, {
			subject: env.user.id,
			sid: current.session.id,
			clientIds: [clientId],
		});
		expect(result).toMatchObject({ clientId, outcome: 'delivered' });
		expect(env.sent).toHaveLength(1);
		expect(decodeJwt(env.sent[0]?.token ?? '')['sid']).toBe(payload['sid']);
	});
});
