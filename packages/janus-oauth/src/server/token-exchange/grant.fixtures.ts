/** Specs only: a server with the token exchange grant, a client registered for it and tokens to exchange. */

import {
	ada,
	codeOf,
	query,
	redirectUri,
	type setup,
	tokenRequest,
} from '../../../test/flow';
import { hashOAuthSecret } from '../../secrets';
import { TOKEN_EXCHANGE_GRANT } from '../../store/types';
import type { OAuthClientCredentials } from '../client-auth';
import type { DPoPRequest } from '../dpop/endpoint-proof';
import { pair, storeVariant } from './exchange.fixtures';
import type {
	OAuthTokenExchangeContext,
	OAuthTokenExchangePolicy,
} from './options';

export const exchangerId = 'exchanger-1';
export const exchangerSecret = 'exchanger/secret+1';
export const exchanger: OAuthClientCredentials = {
	clientId: exchangerId,
	clientSecret: exchangerSecret,
};

/** The policy answer, or `null`, or a function of what the policy is given. */
export type PolicySpec =
	| OAuthTokenExchangePolicy
	| null
	| ((context: OAuthTokenExchangeContext) => OAuthTokenExchangePolicy | null);

/** The `tokenExchange` option a spec passes to `setup`; `seen` collects what the policy was given. */
export function policyOption(
	answer: PolicySpec = { mode: 'delegation' },
	seen: OAuthTokenExchangeContext[] = [],
) {
	return {
		policy: (context: OAuthTokenExchangeContext) => {
			seen.push(context);
			return typeof answer === 'function' ? answer(context) : answer;
		},
	};
}

type User = Awaited<ReturnType<ReturnType<typeof setup>['auth']['create']>>;
type Base = Pick<
	ReturnType<typeof setup>,
	'auth' | 'store' | 'oauth' | 'clock' | 'ready'
> & { readonly user?: User };

/**
 * Registers a confidential client for the grant on `env` and answers helpers:
 * `issue` an access token of a user (to the public client, scopes `read write`),
 * `exchange` with the exchanging client's credentials, and `insertions`, the
 * number of access tokens stored since.
 */
export async function withExchanger<E extends Base>(env: E) {
	await env.ready;
	await env.store.upsertClient({
		id: exchangerId,
		name: 'Exchanging client',
		redirectUris: [redirectUri],
		source: 'registered',
		createdAt: env.clock.now(),
		expiresAt: null,
		tokenEndpointAuthMethod: 'client_secret_basic',
		secretHash: hashOAuthSecret(exchangerSecret),
		grantTypes: [TOKEN_EXCHANGE_GRANT],
	});
	const owner = env.user ?? (await env.auth.create(ada));
	const bob = await env.auth.create({
		email: 'bob@example.test',
		name: 'Bob',
	});
	const original = env.store.insertAccessToken.bind(env.store);
	let stored = 0;
	(env.store as { insertAccessToken: typeof original }).insertAccessToken = (
		record,
	) => {
		stored += 1;
		return original(record);
	};

	const issue = async (
		user: User = owner,
		scopes = ['read', 'write'],
		dpop?: DPoPRequest,
	) => {
		const { requestId } = await env.oauth.authorize(query());
		const { redirectTo, grantId } = await env.oauth.approve(user, requestId, {
			scopes,
		});
		const answer = await env.oauth.exchangeCode(
			tokenRequest(codeOf(redirectTo)),
			null,
			dpop,
		);
		return { token: answer.access_token, grantId };
	};
	const exchange = (
		subject: string | undefined,
		extra: Readonly<Record<string, string | undefined>> = {},
		options: {
			credentials?: OAuthClientCredentials | null;
			dpop?: DPoPRequest;
		} = {},
	) =>
		env.oauth.exchange(
			{
				grant_type: TOKEN_EXCHANGE_GRANT,
				...pair(subject, extra['actor_token']),
				...extra,
			},
			options.credentials === undefined ? exchanger : options.credentials,
			options.dpop,
		);
	return {
		...env,
		owner,
		bob,
		issue,
		exchange,
		insertions: () => stored,
	};
}

/**
 * An access token of `issued.token`'s user that the exchanging client holds
 * under a grant of its own, as a real one is (an exchanged token sits under
 * another client's grant, and is refused as an actor).
 */
export async function exchangerTokenOf(
	env: Pick<Base, 'store' | 'clock'>,
	issued: { readonly token: string; readonly grantId: string },
): Promise<string> {
	const held = await env.store.findGrant(issued.grantId);
	if (held === null) throw new Error('no such grant');
	const grant = await env.store.upsertGrant({
		...held,
		id: crypto.randomUUID(),
		clientId: exchangerId,
	});
	return storeVariant(env, issued.token, {
		clientId: exchangerId,
		grantId: grant.id,
	});
}
