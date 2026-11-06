import { ada } from './consent.fixtures';
import { clientId, codeOf, query, setup, tokenRequest } from './flow.fixtures';

export const DAY = 86_400_000;

export async function opened(options: Parameters<typeof setup>[0] = {}) {
	const env = setup(options);
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo, grantId } = await env.oauth.approve(user, requestId);
	const first = await env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo)));
	return { ...env, user, grantId, first };
}

export const refreshRequest = (
	refresh_token: string,
	overrides: Readonly<Record<string, string | undefined>> = {},
) => ({
	grant_type: 'refresh_token',
	refresh_token,
	client_id: clientId,
	...overrides,
});
