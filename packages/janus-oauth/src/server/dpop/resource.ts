/** The DPoP proof of a protected-resource request (RFC 9449 §7): checked against the access token it presents. */

import { OAuthError, UseDPoPNonceError } from '../errors';
import type { ServerContext } from '../options';
import { checkedProof } from './endpoint-proof';

/** Why `authenticateRequest` refused a request, and how to challenge it. */
export interface OAuthRefusal {
	/** The scheme the `WWW-Authenticate` challenge names. */
	readonly scheme: 'Bearer' | 'DPoP';
	/** `invalid_request` (no credentials), `invalid_token`, `invalid_dpop_proof` or `use_dpop_nonce`. */
	readonly error: string;
	/**
	 * For `invalid_dpop_proof`: the failed check, in a few words (`htm does not
	 * match`, `the proof was already used`), the one the token endpoint gives.
	 * Never the proof, a token, a URL or a key. The challenge's
	 * `error_description`.
	 */
	readonly description?: string;
	/** For `use_dpop_nonce`: the value of the `DPoP-Nonce` response header. */
	readonly nonce?: string;
}

/** What a proof is checked against: the request's headers, method and URL. */
export interface ProofRequest {
	readonly headers: Headers;
	readonly method?: string;
	readonly url?: string;
}

const refused = (
	error: string,
	extra: { nonce?: string; description?: string } = {},
): { refused: OAuthRefusal } => ({
	refused: {
		scheme: 'DPoP',
		error,
		...(extra.description === undefined
			? {}
			: { description: extra.description }),
		...(extra.nonce === undefined ? {} : { nonce: extra.nonce }),
	},
});

const badProof = (description: string) =>
	refused('invalid_dpop_proof', { description });

/**
 * The thumbprint of the key that signed the request's `DPoP` proof, which
 * must name `token` (`ath`), this method and this URL, or the refusal. A
 * request without a method and URL cannot be checked and is refused. A store
 * outage of the replay cache rejects.
 */
export async function resourceProofJkt(
	ctx: ServerContext,
	request: ProofRequest,
	token: string,
): Promise<{ readonly jkt: string } | { readonly refused: OAuthRefusal }> {
	const settings = ctx.dpop;
	if (settings === null) return refused('invalid_token');
	const proofs = request.headers.get('dpop');
	if (proofs === null) return badProof('the request has no DPoP proof');
	if (request.method === undefined || request.url === undefined) {
		return badProof(
			'the request has no method or URL to check the proof against',
		);
	}
	try {
		const proof = await checkedProof(
			ctx,
			settings,
			{ proof: proofs, method: request.method, url: request.url },
			token,
		);
		return { jkt: proof.jkt };
	} catch (error) {
		if (error instanceof UseDPoPNonceError) {
			return refused('use_dpop_nonce', { nonce: error.nonce });
		}
		if (error instanceof OAuthError && error.code === 'invalid_dpop_proof') {
			return badProof(error.message);
		}
		throw error;
	}
}
