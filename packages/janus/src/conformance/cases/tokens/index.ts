import type { ConformanceCase } from '../../types';
import { tokenAttemptCases } from './attempts';
import { tokenChangeEmailCases } from './change-email';
import { tokenDeletionCases } from './deletion';
import { tokenFindCases } from './find';
import { tokenInsertCases } from './inserts';
import { tokenKindCases } from './kinds';
import { tokenPhoneCases } from './phone';
import { tokenRedemptionCases } from './redemption';
import { tokenSocialFlowCases } from './social-flow';
import { tokenSpendingCases } from './spending';

/** Every case of the token store, in the order they are described. */
export const tokenStoreCases: readonly ConformanceCase[] = [
	...tokenRedemptionCases,
	...tokenAttemptCases,
	...tokenFindCases,
	...tokenSpendingCases,
	...tokenInsertCases,
	...tokenKindCases,
	...tokenChangeEmailCases,
	...tokenSocialFlowCases,
	...tokenPhoneCases,
	...tokenDeletionCases,
];
