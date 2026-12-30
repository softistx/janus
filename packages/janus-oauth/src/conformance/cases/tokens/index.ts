import type { OAuthStoreCase } from '../../types';
import { tokenDetailsCases } from './details';
import { tokenReuseCases } from './reuse';
import { tokenRotateCases } from './rotate';
import { tokenStoredCases } from './stored';

export const tokenCases: readonly OAuthStoreCase[] = [
	...tokenStoredCases,
	...tokenRotateCases,
	...tokenDetailsCases,
	...tokenReuseCases,
];
