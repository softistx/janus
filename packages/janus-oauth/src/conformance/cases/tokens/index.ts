import type { OAuthStoreCase } from '../../types';
import { tokenRotateCases } from './rotate';
import { tokenStoredCases } from './stored';

export const tokenCases: readonly OAuthStoreCase[] = [
	...tokenStoredCases,
	...tokenRotateCases,
];
