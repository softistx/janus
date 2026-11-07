import type { WebhookQueueCase } from '../types';
import { claimCases } from './queue-claim';
import { insertCases } from './queue-insert';
import { roundTripCases } from './queue-round-trip';

/** What an insert keeps, and what a claim answers. */
export const queueCases: readonly WebhookQueueCase[] = [
	...roundTripCases,
	...insertCases,
	...claimCases,
];
