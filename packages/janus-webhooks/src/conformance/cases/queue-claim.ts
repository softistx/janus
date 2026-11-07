import { equal } from '../assert';
import { at, claimAll, eventOf, LEASE, only } from '../fixtures';
import type { WebhookQueueCase } from '../types';

const group = 'queue';

/** Which deliveries a claim takes, and in what order. */
export const claimCases: readonly WebhookQueueCase[] = [
	{
		id: 'queue.notBeforeDue',
		group,
		name: 'claims nothing before it is due — [], never null — and the delivery once it is',
		async run({ queue }) {
			await queue.insertDeliveries(eventOf(), ['crm'], at(1_000));

			equal(
				await claimAll(queue, ['crm'], at(999)),
				[],
				'claimDeliveries one millisecond before it is due answers []',
			);
			only(
				await claimAll(queue, ['crm'], at(1_000)),
				'claimDeliveries at the instant it is due',
			);
		},
	},
	{
		id: 'queue.endpointsFilter',
		group,
		name: 'claims only the deliveries of the endpoints named',
		async run({ queue }) {
			await queue.insertDeliveries(eventOf(), ['crm', 'search'], at(0));

			const claimed = only(
				await claimAll(queue, ['crm'], at(0)),
				'claimDeliveries for one endpoint of two',
			);
			equal(
				claimed.endpoint,
				'crm',
				'claimDeliveries answered a delivery to an endpoint it was not asked for',
			);
		},
	},
	{
		id: 'queue.earliestFirstAndLimit',
		group,
		name: 'claims the earliest due first, the endpoints in the order given, and never more than limit',
		async run({ queue }) {
			const late = eventOf();
			const early = eventOf();
			const middle = eventOf();
			await queue.insertDeliveries(late, ['crm'], at(300));
			await queue.insertDeliveries(early, ['crm'], at(100));
			await queue.insertDeliveries(middle, ['crm'], at(200));
			const lease = at(LEASE);

			const first = await queue.claimDeliveries(['crm'], at(1_000), lease, 2);
			equal(
				first.map((one) => one.event.id),
				[early.id, middle.id],
				'claimDeliveries with limit 2: the two due earliest, earliest first',
			);
			const next = await queue.claimDeliveries(['crm'], at(1_000), lease, 2);
			equal(
				next.map((one) => one.event.id),
				[late.id],
				'claimDeliveries again: what the limit left',
			);

			const other = eventOf();
			await queue.insertDeliveries(other, ['search'], at(0));
			await queue.insertDeliveries(other, ['audit'], at(500));
			const walked = await queue.claimDeliveries(
				['audit', 'search'],
				at(1_000),
				lease,
				1,
			);
			equal(
				walked.map((one) => one.endpoint),
				['audit'],
				'claimDeliveries walks the endpoints in the order given: the caller rotates them to share the limit',
			);
		},
	},
];
