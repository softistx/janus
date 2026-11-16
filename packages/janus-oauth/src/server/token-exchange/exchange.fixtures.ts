/** Specs only: a server context, and access tokens of several users and clients to exchange. */

import {
	ada,
	clientId,
	codeOf,
	issuer,
	otherResource,
	query,
	resource,
	setup,
	tokenRequest,
} from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import type { OAuthAccessTokenRecord } from '../../store/types';
import { resolveOptions } from '../options';
import { ACCESS_TOKEN_TYPE } from './token-pair';

/** The server context of a spec environment: its auth, store and clock, with token exchange on. */
export function contextOf(
	env: Pick<ReturnType<typeof setup>, 'auth' | 'store' | 'clock'>,
) {
	return resolveOptions({
		auth: env.auth,
		store: env.store,
		issuer,
		resources: {
			[resource]: { scopes: ['read', 'write'] },
			[otherResource]: { scopes: ['read'] },
		},
		clock: env.clock,
		tokenExchange: { policy: () => ({ mode: 'delegation' }) },
	});
}

export async function exchangeEnv() {
	const env = setup();
	await env.ready;
	const ctx = contextOf(env);
	const ada1 = await env.auth.create(ada);
	const bob = await env.auth.create({ email: 'bob@example.test', name: 'Bob' });
	/** An access token of `user` issued to the public client. */
	const issue = async (user = ada1) => {
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo, grantId } = await env.oauth.approve(user, requestId);
		const answer = await env.oauth.exchangeCode(
			tokenRequest(codeOf(redirectTo)),
		);
		return { token: answer.access_token, grantId };
	};
	return { ...env, ctx, ada: ada1, bob, issue, clientId };
}

/** The request parameters of an exchange of `subject` (and `actor`). */
export const pair = (
	subject?: string,
	actor?: string,
	types: { subject?: string; actor?: string } = {},
): Record<string, string | undefined> => ({
	subject_token: subject,
	subject_token_type:
		subject === undefined ? undefined : (types.subject ?? ACCESS_TOKEN_TYPE),
	actor_token: actor,
	actor_token_type:
		actor === undefined ? undefined : (types.actor ?? ACCESS_TOKEN_TYPE),
});

/** Stores a copy of the access token `token` carrying `changes`, and answers its secret. */
export async function storeVariant(
	env: Pick<Awaited<ReturnType<typeof exchangeEnv>>, 'store'>,
	token: string,
	changes: Partial<OAuthAccessTokenRecord>,
): Promise<string> {
	const record = await env.store.findAccessToken(hashOAuthSecret(token));
	if (record === null) throw new Error('no such token');
	const secret = `variant-${crypto.randomUUID()}`;
	await env.store.insertAccessToken({
		...record,
		...changes,
		tokenHash: hashOAuthSecret(secret),
	});
	return secret;
}

/** `params` without the parameter `name`. */
export function without(
	params: Readonly<Record<string, string | undefined>>,
	name: string,
): Record<string, string | undefined> {
	return Object.fromEntries(Object.entries(params).filter(([k]) => k !== name));
}
