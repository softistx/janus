import type { OAuthStoreCase } from '../../types';
import { tokenDetailsCases } from './details';
import { tokenRotateCases } from './rotate';
import { tokenStoredCases } from './stored';

export const tokenCases: readonly OAuthStoreCase[] = [
	...tokenStoredCases,
	...tokenRotateCases,
	...tokenDetailsCases,
];
