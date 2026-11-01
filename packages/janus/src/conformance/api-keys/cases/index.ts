import type { ApiKeyCase } from '../types';
import { apiKeyInsertCases } from './insert';
import { apiKeyRevokeCases } from './revoke';
import { apiKeyTouchCases } from './touch';

/** Every case of the API key store, outages aside, in the order they are described. */
export const apiKeyStoreCases: readonly ApiKeyCase[] = [
	...apiKeyInsertCases,
	...apiKeyTouchCases,
	...apiKeyRevokeCases,
];
