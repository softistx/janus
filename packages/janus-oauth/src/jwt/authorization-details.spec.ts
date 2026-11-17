import { describe, expect, it } from 'bun:test';
import { decodeJwt } from 'jose';
import { bearer, resource, tokenRequest } from '../../test/flow';
import { createMemorySigningKeys } from '../keys/memory';
import { rotateSigningKeys } from '../keys/rotate';
import {
	account,
	consented,
	detailsSetup,
	payment,
	wire,
} from '../server/authorization-details.fixtures';
import {
	type AccessTokenClaimsContext,
	type AccessTokenClaimsHook,
	RESERVED_ACCESS_TOKEN_CLAIMS,
} from './sign';

async function jwtDetails(claims?: AccessTokenClaimsHook) {
	const keys = createMemorySigningKeys();
	const env = await detailsSetup({
		accessTokens: {
			format: 'jwt',
			keys,
			...(claims === undefined ? {} : { claims }),
		},
	});
	await rotateSigningKeys(keys, {
		now: env.clock.now(),
		lead: '1h',
		retireAfter: '2h',
		alg: 'ES256',
	});
	return env;
}

describe('authorization_details in a JWT access token (RFC 9396 §9.1)', () => {
	it('carries the details as a claim, and the token still authenticates', async () => {
		const env = await jwtDetails();
		const { code } = await consented(env, { details: [payment, account] });
		const { access_token } = await env.oauth.exchange(tokenRequest(code));
		expect(decodeJwt(access_token)['authorization_details']).toEqual([
			payment,
			account,
		]);
		expect(
			(await env.oauth.authenticate(bearer(access_token), { resource }))
				?.authorizationDetails,
		).toEqual([payment, account]);
	});

	it('carries the narrowed details of a narrowed token', async () => {
		const env = await jwtDetails();
		const { code } = await consented(env, { details: [payment, account] });
		const { access_token } = await env.oauth.exchange(
			tokenRequest(code, { authorization_details: wire(payment) }),
		);
		expect(decodeJwt(access_token)['authorization_details']).toEqual([payment]);
	});

	it('leaves the claim out when there are no details', async () => {
		const env = await jwtDetails();
		const { code } = await consented(env, { details: [] });
		const { access_token } = await env.oauth.exchange(tokenRequest(code));
		expect(decodeJwt(access_token)).not.toHaveProperty('authorization_details');
	});

	it('gives the claims hook the details of the token', async () => {
		const seen: AccessTokenClaimsContext[] = [];
		const env = await jwtDetails((context) => {
			seen.push(context);
			return undefined;
		});
		const { code } = await consented(env, { details: [payment] });
		const { access_token } = await env.oauth.exchange(tokenRequest(code));
		expect(seen[0]?.authorizationDetails).toEqual([payment]);
		expect(decodeJwt(access_token)['authorization_details']).toEqual([payment]);
	});

	it('refuses a hook that sets the claim: it is reserved', async () => {
		const env = await jwtDetails(() => ({ authorization_details: [] }));
		const { code } = await consented(env, { details: [payment] });
		await expect(env.oauth.exchange(tokenRequest(code))).rejects.toThrow(
			"cannot set the reserved claim 'authorization_details'",
		);
		expect(RESERVED_ACCESS_TOKEN_CLAIMS).toContain('authorization_details');
	});
});
