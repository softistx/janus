import type { RefusedDelivery } from '../../queue/limits';
import type { QueuedDelivery } from '../../queue/types';
import { equal } from '../assert';
import { at, eventOf, failed, LEASE } from '../fixtures';
import type { WebhookQueueLimitCase } from '../types';

const group = 'limits';

/** The endpoints a claim answered, in its order. */
const endpointsOf = (claimed: readonly QueuedDelivery[]) =>
	claimed.map((one) => one.endpoint);

/** What `onRefused` got, as the fields a case compares. */
const refusalsOf = (refused: readonly RefusedDelivery[]) =>
	refused.map((one) => [one.event.id, one.endpoint, one.group, one.maxPending]);

/**
 * What a queue that takes `WebhookQueueLimits` does with them — and, with
 * none, that an orphan claim starts from a rotating endpoint.
 */
export const webhookQueueLimitCases: readonly WebhookQueueLimitCase[] = [
	{
		id: 'limits.rotatingStart',
		group,
		name: 'starts each orphan claim after the endpoint the last one began with',
		async run(open) {
			const queue = await open({});
			for (let n = 0; n < 3; n += 1) {
				await queue.insertDeliveries(eventOf(), ['a'], at(0));
			}
			await queue.insertDeliveries(eventOf(), ['b'], at(0));

			const walked: string[] = [];
			for (let n = 0; n < 3; n += 1) {
				walked.push(
					...endpointsOf(
						await queue.claimOrphanedDeliveries([], at(0), at(LEASE), 1),
					),
				);
			}
			equal(
				walked,
				['a', 'b', 'a'],
				'claimOrphanedDeliveries, one at a time: the backlog of a does not take the claim b is due',
			);
		},
	},
	{
		id: 'limits.maxInFlight',
		group,
		name: 'claims no more than maxInFlight of one endpoint at once, until a delete or a lapsed lease frees one',
		async run(open) {
			const queue = await open({ maxInFlight: 2 });
			for (let n = 0; n < 3; n += 1) {
				await queue.insertDeliveries(eventOf(), ['a'], at(0));
			}
			await queue.insertDeliveries(eventOf(), ['b'], at(0));
			const claim = (now: number) =>
				queue.claimDeliveries(['a', 'b'], at(now), at(now + LEASE), 10);

			const first = await claim(0);
			equal(
				endpointsOf(first),
				['a', 'a', 'b'],
				'claimDeliveries with maxInFlight 2: two of a, and b past it',
			);
			equal(await claim(0), [], 'claimDeliveries again: a is at its cap');

			const [done] = first;
			if (done === undefined) throw new Error('claimDeliveries answered none');
			await queue.deleteDelivery(done.id, done.lease);
			equal(
				endpointsOf(await claim(0)),
				['a'],
				'claimDeliveries after a delete: the slot it freed',
			);
			equal(
				endpointsOf(await claim(LEASE)),
				['a', 'a', 'b'],
				'claimDeliveries once every lease has ended: a lapsed lease is not in flight',
			);
		},
	},
	{
		id: 'limits.maxInFlightOrphans',
		group,
		name: 'keeps maxInFlight in an orphan claim, and frees a slot at a retry',
		async run(open) {
			const queue = await open({ maxInFlight: 1 });
			await queue.insertDeliveries(eventOf(), ['a'], at(0));
			await queue.insertDeliveries(eventOf(), ['a'], at(0));
			await queue.insertDeliveries(eventOf(), ['b'], at(0));
			const claim = () =>
				queue.claimOrphanedDeliveries([], at(0), at(LEASE), 10);

			const first = await claim();
			equal(
				endpointsOf(first),
				['a', 'b'],
				'claimOrphanedDeliveries with maxInFlight 1: one of each endpoint',
			);
			const [one] = first;
			if (one === undefined) throw new Error('the claim answered none');
			await queue.scheduleRetry(one.id, one.lease, at(60_000), failed);
			equal(
				endpointsOf(await claim()),
				['a'],
				'claimOrphanedDeliveries after a retry was scheduled: it released the slot',
			);
		},
	},
	{
		id: 'limits.maxPending',
		group,
		name: 'refuses the insert past maxPending for one endpoint, reports it, and inserts the others',
		async run(open) {
			const refused: RefusedDelivery[] = [];
			const queue = await open({
				maxPending: 2,
				onRefused: (one) => {
					refused.push(one);
				},
			});
			const first = eventOf();
			const third = eventOf();
			await queue.insertDeliveries(first, ['a'], at(0));
			await queue.insertDeliveries(eventOf(), ['a'], at(0));

			equal(
				await queue.insertDeliveries(third, ['a', 'b'], at(0)),
				1,
				'insertDeliveries past maxPending for a: only b is new',
			);
			equal(
				refusalsOf(refused),
				[[third.id, 'a', null, 2]],
				'onRefused: the delivery to a, once',
			);
			equal(
				await queue.insertDeliveries(first, ['a'], at(0)),
				0,
				'insertDeliveries of an event already held: kept',
			);
			equal(refused.length, 1, 'a delivery already held is not refused');

			const [held] = await queue.claimDeliveries(['a'], at(0), at(LEASE), 1);
			if (held === undefined) throw new Error('claimDeliveries answered none');
			equal(
				await queue.insertDeliveries(eventOf(), ['a'], at(0)),
				0,
				'insertDeliveries while one of the two is claimed: a claimed delivery still waits',
			);
			await queue.deleteDelivery(held.id, held.lease);
			equal(
				await queue.insertDeliveries(eventOf(), ['a'], at(0)),
				1,
				'insertDeliveries after a delete: there is room again',
			);
		},
	},
	{
		id: 'limits.groupOf',
		group,
		name: 'counts both caps per group of endpoints, when groupOf names one',
		async run(open) {
			const refused: RefusedDelivery[] = [];
			const queue = await open({
				maxInFlight: 1,
				maxPending: 2,
				groupOf: (endpoint) => endpoint.slice(0, endpoint.indexOf(':')),
				onRefused: (one) => {
					refused.push(one);
				},
			});
			const every = ['t1:a', 't1:b', 't2:a'];
			equal(
				await queue.insertDeliveries(eventOf(), every, at(0)),
				3,
				'insertDeliveries: two for the group t1, one for t2',
			);
			const second = eventOf();
			equal(
				await queue.insertDeliveries(second, ['t1:a', 't2:a'], at(0)),
				1,
				'insertDeliveries past maxPending for the group t1: only t2 is new',
			);
			equal(
				refusalsOf(refused),
				[[second.id, 't1:a', 't1', 2]],
				'onRefused: the delivery to t1:a, with its group',
			);
			equal(
				endpointsOf(await queue.claimDeliveries(every, at(0), at(LEASE), 10)),
				['t1:a', 't2:a'],
				'claimDeliveries with maxInFlight 1 per group: one of t1, one of t2',
			);
		},
	},
];
