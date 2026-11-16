import { describe, expect, it } from 'bun:test';
import { basic } from '../../test/flow';
import {
	exchanger,
	policyOption,
	withExchanger,
} from '../server/token-exchange/grant.fixtures';
import { ACCESS_TOKEN_TYPE } from '../server/token-exchange/token-pair';
import { TOKEN_EXCHANGE_GRANT } from '../store/types';
import { form, get, wire } from './endpoints.fixtures';

async function wireExchange() {
	const env = wire({ tokenExchange: policyOption() });
	return { ...env, ...(await withExchanger(env)) };
}

const body = (subject: string) => ({
	grant_type: TOKEN_EXCHANGE_GRANT,
	subject_token: subject,
	subject_token_type: ACCESS_TOKEN_TYPE,
});

describe('token endpoint: token exchange', () => {
	it('answers the delegated token as JSON, with its issued type and no refresh token', async () => {
		const env = await wireExchange();
		const { token } = await env.issue();
		const response = await env.endpoints.token(
			form(body(token), {
				authorization: basic(exchanger.clientId, exchanger.clientSecret),
			}),
		);
		expect(response.status).toBe(200);
		expect(response.headers.get('cache-control')).toBe('no-store');
		const answer = (await response.json()) as Record<string, unknown>;
		expect(answer).toMatchObject({
			token_type: 'Bearer',
			issued_token_type: ACCESS_TOKEN_TYPE,
			scope: 'read write',
		});
		expect(answer).not.toHaveProperty('refresh_token');
	});

	it('answers 401 invalid_client for a request with no client authentication', async () => {
		const env = await wireExchange();
		const { token } = await env.issue();
		const response = await env.endpoints.token(
			form({ ...body(token), client_id: exchanger.clientId }),
		);
		expect(response.status).toBe(401);
		expect(await response.json()).toMatchObject({ error: 'invalid_client' });
	});

	it('answers 400 access_denied when the policy refuses', async () => {
		const env = wire({ tokenExchange: policyOption(null) });
		const helpers = await withExchanger(env);
		const { token } = await helpers.issue();
		const response = await env.endpoints.token(
			form(body(token), {
				authorization: basic(exchanger.clientId, exchanger.clientSecret),
			}),
		);
		expect(response.status).toBe(400);
		expect(await response.json()).toMatchObject({ error: 'access_denied' });
	});

	it('lists the grant in the metadata only when tokenExchange is configured', async () => {
		const on = await wireExchange();
		const off = wire();
		const grants = async (endpoints: typeof on.endpoints) =>
			(
				(await (
					await endpoints.metadata(
						get('/.well-known/oauth-authorization-server'),
					)
				).json()) as { grant_types_supported: string[] }
			).grant_types_supported;
		expect(await grants(on.endpoints)).toContain(TOKEN_EXCHANGE_GRANT);
		expect(await grants(off.endpoints)).not.toContain(TOKEN_EXCHANGE_GRANT);
	});
});
