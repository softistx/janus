/**
 * The value of the flow cookie: the secret, a dot, and the flow's contents
 * (`FlowMeta`) in base64url. The contents are not secret and are bound to the
 * stored token by a keyed hash (`flow-secret.ts`), so a changed cookie is
 * `FLOW_MISMATCH`. A plain separator format, not JSON: reading a cookie
 * the visitor controls never throws.
 *
 * Four parts for a plain flow (type, provider, link, returnTo); six when the
 * flow asked for a step-up, the space-joined `acr_values` and the `max_age`
 * digits added, each empty when not asked.
 */

import type { FlowMeta } from './flow-secret';
import { decodeStepUp, encodeStepUp } from './step-up-request';

const SECRET = /^[A-Za-z0-9_-]{43}$/;
const BODY = /^[A-Za-z0-9_-]*$/;
/**
 * The longest flow cookie value `unpackFlow` reads (more than a type, a
 * provider and a path of 2048 characters can come to); `beginFlow` refuses to
 * issue a longer one.
 */
export const MAX_FLOW = 4096;

/** The cookie's value for this secret and these contents. */
export function packFlow(secret: string, meta: FlowMeta): string {
	const body = [
		meta.type,
		meta.provider,
		meta.link ? '1' : '0',
		meta.returnTo ?? '',
		...(meta.stepUp === null
			? []
			: [encodeStepUp(meta.stepUp).acr, encodeStepUp(meta.stepUp).maxAge]),
	].join('\u0000');
	return `${secret}.${Buffer.from(body).toString('base64url')}`;
}

/** The secret and contents a cookie's value holds, or `null` for anything else. */
export function unpackFlow(
	flow: unknown,
): { readonly secret: string; readonly meta: FlowMeta } | null {
	if (typeof flow !== 'string' || flow.length > MAX_FLOW) return null;
	const [secret, body, ...rest] = flow.split('.');
	if (
		rest.length > 0 ||
		secret === undefined ||
		body === undefined ||
		!SECRET.test(secret) ||
		!BODY.test(body)
	) {
		return null;
	}
	const parts = Buffer.from(body, 'base64url').toString('utf8').split('\u0000');
	const [type, provider, link, returnTo, acr, maxAge] = parts;
	const stepUp =
		parts.length === 6 ? decodeStepUp(acr ?? '', maxAge ?? '') : null;
	if (
		(parts.length !== 4 && !(parts.length === 6 && stepUp !== null)) ||
		type === undefined ||
		provider === undefined ||
		returnTo === undefined ||
		(link !== '0' && link !== '1')
	) {
		return null;
	}
	return {
		secret,
		meta: {
			type,
			provider,
			link: link === '1',
			returnTo: returnTo === '' ? null : returnTo,
			stepUp,
		},
	};
}
