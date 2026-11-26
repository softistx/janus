import type { ApiKeyCase } from '../types';
import { apiKeyBoundCases } from './bound';
import { apiKeyExpiryCases } from './expiry';
import { apiKeyInsertCases } from './insert';
import { apiKeyRevokeCases } from './revoke';
import { apiKeyServiceCases } from './service';
import { apiKeyTouchCases } from './touch';
import { apiKeyUpdateCases } from './update';
import { apiKeyUserBoundCases } from './user-bound';

/** Every case of the API key store, outages aside, in the order they are described. */
export const apiKeyStoreCases: readonly ApiKeyCase[] = [
	...apiKeyInsertCases,
	...apiKeyTouchCases,
	...apiKeyRevokeCases,
	...apiKeyBoundCases,
	...apiKeyUserBoundCases,
	...apiKeyServiceCases,
	...apiKeyUpdateCases,
	...apiKeyExpiryCases,
];
