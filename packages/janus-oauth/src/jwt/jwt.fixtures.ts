/** Specs only: a server that signs JWT access tokens, and one token issued through it. */

import {
	ada,
	codeOf,
	query,
	setup,
	tokenRequest,
	withRefresh,
} from '../../test/flow';
import { createMemorySigningKeys } from '../keys/memory';
import { rotateSigningKeys } from '../keys/rotate';
import type { SigningAlg } from '../keys/types';
import type { AccessTokenClaimsHook } from './sign';

export async function jwtSetup(
	overrides: Parameters<typeof setup>[0] = {},
	alg: SigningAlg = 'ES256',
	claims?: AccessTokenClaimsHook,
) {
	const keys = createMemorySigningKeys();
	const env = setup({
		accessTokens: {
			format: 'jwt',
			keys,
			...(claims === undefined ? {} : { claims }),
		},
		...overrides,
	});
	await rotateSigningKeys(keys, {
		now: env.clock.now(),
		lead: '1h',
		retireAfter: '2h',
		alg,
	});
	await env.ready;
	const user = await env.auth.create(ada);
	return { ...env, keys, user };
}

/** Runs authorize, approve and the code exchange; answers the token response and the grant. */
export async function issueJwt(env: Awaited<ReturnType<typeof jwtSetup>>) {
	const { requestId } = await env.oauth.authorize(query());
	const { redirectTo, grantId } = await env.oauth.approve(env.user, requestId, {
		scopes: ['read'],
	});
	const tokens = withRefresh(
		await env.oauth.exchangeCode(tokenRequest(codeOf(redirectTo))),
	);
	return { tokens, grantId };
}
