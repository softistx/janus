/** The step-up check of `social.complete`: what a refusal carries, and the proof an answer echoes. */

import { SocialError } from '../../errors/janus-error';
import type { SocialIdentity } from '../config';
import type { SocialStepUpProof } from '../types';
import type { FlowMeta } from './flow-secret';
import { proveStepUp } from './step-up-proof';

/**
 * `SOCIAL_STEP_UP_UNMET` for a flow whose provider no longer supports the
 * step-up it asked for (the configuration changed between `start` and the
 * callback): refused before the provider is called.
 */
export function unsupportedStepUp(meta: FlowMeta, where: string): SocialError {
	return new SocialError(
		'SOCIAL_STEP_UP_UNMET',
		`${where}: the flow asked for a step-up and the provider does not support it`,
		{ provider: meta.provider, returnTo: meta.returnTo, flowSpent: true },
	);
}

/**
 * The proof to echo for this flow: `null` for a plain flow, the proof for one
 * whose identity holds up its step-up request, else `SOCIAL_STEP_UP_UNMET`
 * (`reason` for logs). Neither the asked nor the reported `acr` is in the
 * message.
 */
export function stepUpOutcome(
	meta: FlowMeta,
	identity: Pick<SocialIdentity, 'acr' | 'authTime'>,
	now: Date,
	where: string,
): SocialStepUpProof | null {
	if (meta.stepUp === null) return null;
	const proof = proveStepUp(meta.stepUp, identity, now);
	if (typeof proof !== 'string') return proof;
	throw new SocialError(
		'SOCIAL_STEP_UP_UNMET',
		`${where}: the provider's answer does not prove the step-up the flow asked for`,
		{
			provider: meta.provider,
			reason: proof,
			returnTo: meta.returnTo,
			flowSpent: true,
		},
	);
}
