/**
 * What one social flow's secret yields: the `state`, `nonce` and PKCE
 * `codeVerifier` the provider is given, and the keyed hash that binds the
 * flow cookie's contents to the token the store holds. **Nothing here is
 * stored**: the cookie holds the secret, the store only its hash and the
 * binding, so the three values are recomputed at the callback.
 *
 * Each value is an HMAC-SHA256 of its own label under the secret, so none
 * reveals another and none reveals the secret.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SocialStepUpRequest } from '../config';
import { encodeStepUp } from './step-up-request';

/** What the provider is handed, all derived from the secret. */
export interface FlowValues {
	readonly state: string;
	readonly nonce: string;
	/** 43 characters of base64url: inside RFC 7636's 43 to 128. */
	readonly codeVerifier: string;
}

/** What the cookie carries beside the secret, and the binding covers. */
export interface FlowMeta {
	readonly type: string;
	readonly provider: string;
	/** A path of this site, or `null`. */
	readonly returnTo: string | null;
	/** `true` for `social.link`: the token then belongs to a user. */
	readonly link: boolean;
	/** The step-up the flow asked for, or `null` for a plain flow. */
	readonly stepUp: SocialStepUpRequest | null;
}

const hmac = (secret: string, label: string): Buffer =>
	createHmac('sha256', secret).update(label).digest();

/** The `state`, `nonce` and `codeVerifier` of the flow this secret opened. */
export function deriveFlow(secret: string): FlowValues {
	return {
		state: hmac(secret, 'janus.social.state').toString('base64url'),
		nonce: hmac(secret, 'janus.social.nonce').toString('base64url'),
		codeVerifier: hmac(secret, 'janus.social.verifier').toString('base64url'),
	};
}

/**
 * The binding of a flow's contents: a keyed hash, hex, stored as the token's
 * `codeHash`. `userId` is the token's, so a link flow cannot be completed as
 * a sign-in nor the reverse.
 */
export function bindingOf(
	secret: string,
	meta: FlowMeta,
	userId: string,
): string {
	// A step-up is appended only when there is one, so a plain flow's binding
	// stays what it always was (`flow-cookie-value.step-up.spec.ts` pins it).
	const stepUp =
		meta.stepUp === null
			? []
			: [
					`acr:${encodeStepUp(meta.stepUp).acr}`,
					`max-age:${encodeStepUp(meta.stepUp).maxAge}`,
				];
	return createHmac('sha256', secret)
		.update(
			[
				'janus.social.binding',
				userId,
				meta.type,
				meta.provider,
				meta.link ? 'link' : 'sign-in',
				meta.returnTo ?? '',
				...stepUp,
			].join('\u0000'),
		)
		.digest('hex');
}

/** Whether two strings are equal, in time that does not depend on where they differ. */
export function sameText(a: string, b: string): boolean {
	const left = Buffer.from(a);
	const right = Buffer.from(b);
	return left.length === right.length && timingSafeEqual(left, right);
}
