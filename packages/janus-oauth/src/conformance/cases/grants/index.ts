import type { OAuthStoreCase } from '../../types';
import { grantRevokeCases } from './revoke';
import { grantUpsertCases } from './upsert';

export const grantCases: readonly OAuthStoreCase[] = [
	...grantUpsertCases,
	...grantRevokeCases,
];
