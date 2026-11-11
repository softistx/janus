import { basicCases } from './basic';
import { ruleCases } from './rules';
import type { SigningKeyStoreCase } from './types';

export const signingKeyCases: readonly SigningKeyStoreCase[] = [
	...basicCases,
	...ruleCases,
];
