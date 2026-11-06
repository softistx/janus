import { ada } from '../server/consent.fixtures';
import {
	clientId,
	codeOf,
	issuer,
	query,
	redirectUri,
	resource,
	setup,
	verifier,
} from '../server/flow.fixtures';
import { createOAuthEndpoints } from './endpoints';

export function wire(overrides: Parameters<typeof setup>[0] = {}) {
	const env = setup({
		registration: { dynamic: 'open' },
		...overrides,
	});
	const errors: string[] = [];
	const endpoints = createOAuthEndpoints(env.oauth, {
		consentUrl: '/consent',
		onError: (error) => errors.push(`${error.code}: ${error.message}`),
	});
	return { ...env, endpoints, errors };
}

export const form = (body: Record<string, string>, headers = {}) =>
	new Request(`${issuer}/token`, {
		method: 'POST',
		headers: {
			'content-type': 'application/x-www-form-urlencoded',
			...headers,
		},
		body: new URLSearchParams(body),
	});

export const get = (
	path: string,
	params: Record<string, string | undefined> = {},
) => {
	const url = new URL(path, issuer);
	for (const [k, v] of Object.entries(params)) {
		if (v !== undefined) url.searchParams.set(k, v);
	}
	return new Request(url);
};

export async function approved(env: ReturnType<typeof wire>) {
	await env.ready;
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo } = await env.oauth.approve(user, requestId);
	return codeOf(redirectTo);
}

export const codeBody = (code: string) => ({
	grant_type: 'authorization_code',
	code,
	redirect_uri: redirectUri,
	client_id: clientId,
	resource,
	code_verifier: verifier,
});
