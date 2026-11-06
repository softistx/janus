import type { ConformanceCase } from '../../types';
import { passkeyDeletionCases } from './deletion';
import { passkeyInsertCases } from './inserts';
import { passkeyReadCases } from './reads';
import { passkeyUseCases } from './uses';

/**
 * Every case of the optional passkey store, in the order they are described.
 * Each needs `stores.passkeys`, and is skipped — with its reason — when the
 * harness opens stores without it.
 */
export const passkeyStoreCases: readonly ConformanceCase[] = [
	...passkeyReadCases,
	...passkeyInsertCases,
	...passkeyUseCases,
	...passkeyDeletionCases,
];
