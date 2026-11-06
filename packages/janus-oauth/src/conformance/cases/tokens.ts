import type { OAuthStoreCase } from '../types';
import { tokenRotateCases } from './tokens.rotate';
import { tokenStoredCases } from './tokens.stored';

export const tokenCases: readonly OAuthStoreCase[] = [
	...tokenStoredCases,
	...tokenRotateCases,
];
