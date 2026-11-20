import { describe, expect, it } from 'bun:test';
import { webhooks } from './deliver';
import {
	endpoint,
	endpoints,
	eventOf,
	held,
	pause,
	secret,
	until,
	url,
	waitingIn,
} from './durable.fixtures';
import { createMemoryWebhookQueue } from './queue/memory';
import type { WebhookQueue } from './queue/types';

// The edges of insert-only mode and of redeliver(event, endpointId).

const idOf = (event: { id: string; type: string }) =>
	`${event.id}:${event.type}:crm`;

describe('webhooks({ deliver: false }) edges', () => {
	it('never sends a delivery already queued, however long it waits', async () => {
		const queue = createMemoryWebhookQueue();
		const never = endpoint(200);
		await queue.insertDeliveries(eventOf(), ['crm'], new Date());
		const api = webhooks({
			endpoints,
			queue,
			fetch: never.fetch,
			deliver: false,
			poll: '20ms',
		});
		await pause(120);
		expect(never.sent).toEqual([]);
		await api.close();
		expect(never.sent).toEqual([]);
	});

	it('close() waits for an insert still in flight', async () => {
		const real = createMemoryWebhookQueue();
		let release: () => void = () => {};
		const slow: WebhookQueue = {
			...real,
			insertDeliveries: async (event, ids, dueAt) => {
				await new Promise<void>((resolve) => {
					release = resolve;
				});
				return real.insertDeliveries(event, ids, dueAt);
			},
		};
		const api = webhooks({
			endpoints,
			queue: slow,
			fetch: endpoint(200).fetch,
			deliver: false,
		});
		const event = eventOf();
		const accepted = api(event);
		let closed = false;
		const closing = api.close().then(() => {
			closed = true;
		});
		await pause(30);
		expect(closed).toBe(false);
		release();
		await accepted;
		await closing;
		expect(closed).toBe(true);
		expect(await waitingIn(real, [idOf(event)])).toBeDefined();
	});

	it('close() still settles when an insert rejects', async () => {
		const real = createMemoryWebhookQueue();
		const broken: WebhookQueue = {
			...real,
			insertDeliveries: async () => {
				throw new Error('queue down');
			},
		};
		const api = webhooks({
			endpoints,
			queue: broken,
			fetch: endpoint(200).fetch,
			deliver: false,
		});
		const accepted = api(eventOf());
		await expect(accepted).rejects.toThrow(/queue down/);
		await expect(api.close()).resolves.toBeUndefined();
	});
});

describe('redeliver edges', () => {
	it('ignores the endpoint types: an explicit redelivery is sent', async () => {
		const queue = createMemoryWebhookQueue();
		const api = webhooks({
			endpoints: [
				{
					id: 'crm',
					url,
					secrets: [secret] as [string],
					types: ['other.type'],
				},
			] as never,
			queue,
			fetch: endpoint(204).fetch,
			deliver: false,
		});
		const event = eventOf();
		await api(event);
		expect(await waitingIn(queue, ['crm'])).toHaveLength(0);
		expect(await api.redeliver(event, 'crm')).toBe(true);
		expect(await waitingIn(queue, ['crm'])).toHaveLength(1);
		await api.close();
	});

	it('refuses a disabled endpoint returned by a function', async () => {
		const api = webhooks({
			endpoints: () => [
				{ id: 'crm', url, secrets: [secret] as [string], disabled: true },
			],
			queue: createMemoryWebhookQueue(),
			fetch: endpoint(204).fetch,
			deliver: false,
		});
		await expect(api.redeliver(eventOf(), 'crm')).rejects.toThrow(
			/endpoint "crm" is disabled/,
		);
		await api.close();
	});

	it('rejects with the error of an endpoints function that throws', async () => {
		const api = webhooks({
			endpoints: () => {
				throw new Error('lookup failed');
			},
			queue: createMemoryWebhookQueue(),
			fetch: endpoint(204).fetch,
			deliver: false,
		});
		await expect(api.redeliver(eventOf(), 'crm')).rejects.toThrow(
			/lookup failed/,
		);
		await api.close();
	});

	it('answers false while the delivery is claimed by a worker', async () => {
		const queue = createMemoryWebhookQueue();
		const api = webhooks({
			endpoints,
			queue,
			fetch: endpoint(204).fetch,
			deliver: false,
		});
		const event = eventOf();
		expect(await api.redeliver(event, 'crm')).toBe(true);
		expect(await waitingIn(queue, ['crm'])).toHaveLength(1);
		expect(await api.redeliver(event, 'crm')).toBe(false);
		await api.close();
	});

	it('answers false while the request is in flight', async () => {
		const queue = createMemoryWebhookQueue();
		const { answers, fetch } = held();
		const worker = webhooks({ endpoints, queue, fetch });
		const sender = webhooks({
			endpoints,
			queue,
			fetch: endpoint(204).fetch,
			deliver: false,
		});
		const event = eventOf();
		await worker(event);
		await until(() => answers.length === 1);
		expect(await sender.redeliver(event, 'crm')).toBe(false);
		answers[0]?.(204);
		await sender.close();
		await worker.close();
	});
});
