import type { OAuthStoreCase } from '../../types';
import { grantAccessOnlyCases } from './access-only';
import { grantBoundCases } from './bound';
import { grantDetailsCases } from './details';
import { grantRevokeCases } from './revoke';
import { grantRevokeByResourceCases } from './revoke-by-resource';
import { grantSessionCases } from './session';
import { grantUpsertCases } from './upsert';

export const grantCases: readonly OAuthStoreCase[] = [
	...grantUpsertCases,
	...grantRevokeCases,
	...grantRevokeByResourceCases,
	...grantBoundCases,
	...grantSessionCases,
	...grantDetailsCases,
	...grantAccessOnlyCases,
];
