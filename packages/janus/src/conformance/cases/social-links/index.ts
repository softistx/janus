import type { ConformanceCase } from '../../types';
import { socialLinkDeletionCases } from './deletion';
import { socialLinkInsertCases } from './inserts';
import { socialLinkReadCases } from './reads';

/**
 * Every case of the optional social link store, in the order they are
 * described. Each needs `stores.socialLinks`, and is skipped — with its
 * reason — when the harness opens stores without it.
 */
export const socialLinkStoreCases: readonly ConformanceCase[] = [
	...socialLinkReadCases,
	...socialLinkInsertCases,
	...socialLinkDeletionCases,
];
