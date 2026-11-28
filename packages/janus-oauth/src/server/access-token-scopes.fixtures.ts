import {
	ada,
	codeOf,
	query,
	setup,
	tokenRequest,
	withRefresh,
} from '../../test/flow';
import type { AccessTokenScopesContext } from './access-token-scopes';

export const onlyRead = () => ['read'];

export async function issueCode(env: Awaited<ReturnType<typeof opened>>) {
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo, grantId } = await env.oauth.approve(env.user, requestId, {
		scopes: ['read', 'write'],
	});
	const answer = withRefresh(
		await env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo))),
	);
	return { answer, grantId };
}

export async function opened(
	scopes: (
		context: AccessTokenScopesContext,
	) => readonly string[] | Promise<readonly string[]>,
) {
	const env = setup({ accessTokens: { scopes } });
	await env.ready;
	const user = await env.auth.create(ada);
	return { ...env, user };
}

export function countInserts(store: {
	insertAccessToken: (r: never) => unknown;
}) {
	const original = store.insertAccessToken.bind(store);
	const state = { inserted: 0 };
	store.insertAccessToken = (record: never) => {
		state.inserted += 1;
		return original(record);
	};
	return state;
}
