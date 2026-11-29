/**
 * `SocialProvider.satisfiesSecondFactor`: a boolean opt-in, nothing else. Case
 * S24, numbered on from `unverified-holder.ts`.
 */

import type { SocialProvider } from '../../../src/index';
import { idp } from './fixtures';

// ── S24. A flag that is not a boolean ───────────────────────────────────
export const trusting: SocialProvider = {
	...idp,
	// @ts-expect-error `satisfiesSecondFactor` is a boolean
	satisfiesSecondFactor: 'yes',
};

// The opt-in itself compiles.
export const opted: SocialProvider = { ...idp, satisfiesSecondFactor: true };
