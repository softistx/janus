import type { OAuthStoreCase } from '../../types';
import { deviceDecisionCases } from './decide';
import { deviceDetailsCases } from './details';
import { devicePollCases } from './poll';
import { devicePollEdgeCases } from './poll-edges';
import { deviceRecordCases } from './records';
import { deviceRevokeCases } from './revoke';

/**
 * The optional `device` capability: a store that implements none of its four
 * methods skips these cases, with a reason; one that implements some fails
 * them. One that implements all must keep the record, decide it once and hand
 * an approval over once.
 */
export const deviceCases: readonly OAuthStoreCase[] = [
	...deviceRecordCases,
	...deviceDecisionCases,
	...deviceDetailsCases,
	...devicePollCases,
	...devicePollEdgeCases,
	...deviceRevokeCases,
];
