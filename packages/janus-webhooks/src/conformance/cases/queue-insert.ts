import { equal, rejects } from '../assert';
import { at, claimAll, eventOf } from '../fixtures';
import type { WebhookQueueCase } from '../types';

const group = 'queue';

/** How an insert counts, repeats and fails. */
export const insertCases: readonly WebhookQueueCase[] = [
	{
		id: 'queue.insertIsIdempotent',
		group,
		name: 'inserts one delivery per event and endpoint: the same event again is kept as it is',
		async run({ queue }) {
			const event = eventOf();
			equal(
				await queue.insertDeliveries(event, ['crm', 'search'], at(0)),
				2,
				'insertDeliveries: how many were new',
			);
			equal(
				await queue.insertDeliveries(event, ['crm', 'search'], at(0)),
				0,
				'insertDeliveries of the same event again: none is new',
			);

			const claimed = await claimAll(queue, ['crm', 'search'], at(0));
			equal(
				claimed.map((one) => one.id).sort(),
				[`${event.id}:user.created:crm`, `${event.id}:user.created:search`],
				'claimDeliveries: one delivery per endpoint, whatever the inserts',
			);
		},
	},
	{
		id: 'queue.insertNoEndpoint',
		group,
		name: 'inserts nothing for no endpoint, and answers 0',
		async run({ queue }) {
			equal(
				await queue.insertDeliveries(eventOf(), [], at(0)),
				0,
				'insertDeliveries for no endpoint: how many were new',
			);
		},
	},
	{
		id: 'queue.rejectedInsertLeavesNothing',
		group,
		name: 'leaves nothing of an insert it rejected',
		needs: 'faults',
		async run({ queue, faults }) {
			// The fault fails the call as the database would, before it lands:
			// a rejection must not follow a write of some of the endpoints.
			await faults?.fail('insertDeliveries');
			await rejects(
				queue.insertDeliveries(eventOf(), ['a', 'b', 'c'], at(0)),
				'insertDeliveries under an outage should reject',
			);

			const left = await claimAll(queue, ['a', 'b', 'c'], at(0));
			equal(
				left.length,
				0,
				'insertDeliveries rejected, and still left deliveries behind',
			);
		},
	},
];
