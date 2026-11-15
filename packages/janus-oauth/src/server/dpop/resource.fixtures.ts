/** Specs only: an access token bound to a DPoP key, and requests to the resource that carry it. */

import { createHash } from 'node:crypto';
import { resource, tokenRequest } from '../../../test/flow';
import { UseDPoPNonceError } from '../errors';
import { dpopOf, dpopSetup, type Holder } from './endpoint-proof.fixtures';

type Options = Parameters<typeof dpopSetup>[1];

/** A DPoP server with a bound access token (and an unbound one), as a client with `key` got them. */
export async function boundSetup(dpop: Options = {}) {
	const env = await dpopSetup({}, dpop);
	const exchange = async (proof: boolean) => {
		const code = await env.newCode();
		const send = async (nonce?: string) =>
			env.oauth.exchange(
				tokenRequest(code),
				null,
				dpopOf(
					proof
						? await env.key.sign(nonce === undefined ? {} : { nonce })
						: null,
				),
			);
		try {
			return await send();
		} catch (error) {
			if (!(error instanceof UseDPoPNonceError)) throw error;
			return send(error.nonce);
		}
	};
	return {
		...env,
		bound: (await exchange(true)).access_token,
		unbound: (await exchange(false)).access_token,
	};
}

export const athOf = (token: string) =>
	createHash('sha256').update(token).digest('base64url');

/** A proof of `key` for `GET` on the resource with `token`; `claims` override. */
export const proofFor = (
	key: Holder,
	token: string,
	claims: Record<string, unknown> = {},
) => key.sign({ htm: 'GET', htu: resource, ath: athOf(token), ...claims });

/** A request to the resource with the given scheme, token and DPoP headers. */
export function resourceRequest(
	scheme: 'Bearer' | 'DPoP',
	token: string,
	proofs: readonly string[] = [],
	url = resource,
	method = 'GET',
): Request {
	const headers = new Headers({ authorization: `${scheme} ${token}` });
	for (const proof of proofs) headers.append('dpop', proof);
	return new Request(url, { method, headers });
}
