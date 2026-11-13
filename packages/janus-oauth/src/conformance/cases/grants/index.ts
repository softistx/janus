import type { OAuthStoreCase } from '../../types';
import { grantBoundCases } from './bound';
import { grantRevokeCases } from './revoke';
import { grantRevokeByResourceCases } from './revoke-by-resource';
import { grantUpsertCases } from './upsert';

export const grantCases: readonly OAuthStoreCase[] = [
	...grantUpsertCases,
	...grantRevokeCases,
	...grantRevokeByResourceCases,
	...grantBoundCases,
];
