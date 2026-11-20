import { describe, expect, it } from 'bun:test';
import { webhooks } from './deliver';
import { pause, until } from './durable.fixtures';
import type { WebhookEvent } from './event-types';
import { createMemoryWebhookQueue } from './queue/memory';
import type { WebhookQueue } from './queue/types';
import { mintWebhookSecret } from './signature';

// webhooks({ endpoints: (event) => …, queue }): one tenant's backlog, or its
// slow receiver, does not hold the requests every other tenant waits for.

let sequence = 0;
const eventFor = (tenant: string): WebhookEvent => {
	sequence += 1;
	return {
		id: `evt_${sequence}`,
		type: 'order.created',
		occurredAt: new Date(Date.UTC(2026, 10, 19)),
		data: { tenant },
	};
};

const secret = mintWebhookSecret();
const endpoints = (event: WebhookEvent) => [
	{
		id: String(event.data['tenant']),
		url: `https://${event.data['tenant']}.example.test/hook`,
		secrets: [secret] as [string],
	},
];

/** A fetch whose requests wait, each answered by hand, in the order sent. */
function receivers() {
	const requests: { tenant: string; answer: () => void }[] = [];
	const fetch = ((target: string) =>
		new Promise<Response>((resolve) => {
			requests.push({
				tenant: new URL(target).hostname.split('.')[0] ?? '',
				answer: () => resolve(new Response(null, { status: 200 })),
			});
		})) as unknown as typeof globalThis.fetch;
	return { requests, fetch };
}

describe('webhooks({ endpoints: (event) => …, queue }), several tenants', () => {
	it('claims another endpoint’s delivery while one endpoint has a backlog', async () => {
		const { requests, fetch } = receivers();
		const listener = webhooks<WebhookEvent>({
			endpoints,
			queue: createMemoryWebhookQueue(),
			concurrency: 1,
			poll: '5ms',
			fetch,
		});

		// The first request holds the one slot while the others queue up.
		await listener(eventFor('acme'));
		await until(() => requests.length === 1);
		await listener(eventFor('acme'));
		await listener(eventFor('acme'));
		await listener(eventFor('globex'));
		for (let n = 0; n < 4; n += 1) {
			await until(() => requests.length === n + 1);
			requests[n]?.answer();
		}
		await listener.close();

		expect(requests.map((one) => one.tenant)).toEqual([
			'acme',
			'globex',
			'acme',
			'acme',
		]);
	});

	it('keeps a slow endpoint to maxInFlight requests, and claims its next as one ends, without waiting for the poll', async () => {
		const { requests, fetch } = receivers();
		const listener = webhooks<WebhookEvent>({
			endpoints,
			queue: createMemoryWebhookQueue({ maxInFlight: 1 }),
			concurrency: 4,
			poll: '1h',
			fetch,
		});

		await listener(eventFor('acme'));
		await listener(eventFor('acme'));
		await listener(eventFor('acme'));
		await listener(eventFor('globex'));
		await until(() => requests.length === 2);
		await pause(20);
		expect(requests.map((one) => one.tenant)).toEqual(['acme', 'globex']);

		requests[0]?.answer();
		await until(() => requests.length === 3);
		requests[2]?.answer();
		await until(() => requests.length === 4);
		requests[1]?.answer();
		requests[3]?.answer();
		await listener.close();

		expect(requests.map((one) => one.tenant)).toEqual([
			'acme',
			'globex',
			'acme',
			'acme',
		]);
	});
	it('claims no more often than before when the queue has no cap: a request ending wakes no claim', async () => {
		const claims = async (limits?: { maxInFlight: number }) => {
			const { requests, fetch } = receivers();
			const inner = createMemoryWebhookQueue(limits);
			let count = 0;
			const queue: WebhookQueue = {
				...inner,
				claimDeliveries: (...args) => {
					count += 1;
					return inner.claimDeliveries(...args);
				},
				claimOrphanedDeliveries: (...args) => {
					count += 1;
					return inner.claimOrphanedDeliveries(...args);
				},
			};
			const listener = webhooks<WebhookEvent>({
				endpoints,
				queue,
				concurrency: 4,
				poll: '1h',
				fetch,
			});
			await listener(eventFor('acme'));
			await until(() => requests.length === 1);
			await pause(20);
			const before = count;
			requests[0]?.answer();
			await pause(50);
			const after = count;
			await listener.close();
			return after - before;
		};

		expect(await claims()).toBe(0);
		expect(await claims({ maxInFlight: 1 })).toBeGreaterThan(0);
	});
});
