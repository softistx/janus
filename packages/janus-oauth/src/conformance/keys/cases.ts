import { basicCases } from './basic';
import { currentKeyCases } from './current';
import { ruleCases } from './rules';
import type { SigningKeyStoreCase } from './types';

export const signingKeyCases: readonly SigningKeyStoreCase[] = [
	...basicCases,
	...currentKeyCases,
	...ruleCases,
];
