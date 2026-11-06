import type { OAuthStoreCase } from '../types';
import { grantRevokeCases } from './grants.revoke';
import { grantUpsertCases } from './grants.upsert';

export const grantCases: readonly OAuthStoreCase[] = [
	...grantUpsertCases,
	...grantRevokeCases,
];
