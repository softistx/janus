import type { WebhookQueueCase } from '../types';
import { claimCases } from './queue-claim';
import { insertCases } from './queue-insert';
import { roundTripCases } from './queue-round-trip';

const [notBeforeDue, ...claimOrder] = claimCases;

/**
 * What an insert keeps, and what a claim answers. The run order is the
 * published one: `notBeforeDue` runs between the round trips and the inserts,
 * so it is taken out of the claim cases and placed there.
 */
export const queueCases: readonly WebhookQueueCase[] = [
	...roundTripCases,
	...(notBeforeDue ? [notBeforeDue] : []),
	...insertCases,
	...claimOrder,
];
