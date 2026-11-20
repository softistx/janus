import { describe, expect, it } from 'bun:test';
import { webhooks } from './deliver';
import {
	endpoint,
	endpoints,
	eventOf,
	secret,
	until,
	url,
	waitingIn,
} from './durable.fixtures';
import { createMemoryWebhookQueue } from './queue/memory';

// Insert-only mode (`deliver: false`) and redeliver(event, endpointId).

const header = (init: RequestInit, name: string) =>
	new Headers(init.headers).get(name);

describe('webhooks({ deliver: false })', () => {
	it('inserts into the queue and sends nothing; another process delivers', async () => {
		const queue = createMemoryWebhookQueue();
		const never = endpoint(200);
		const api = webhooks({
			endpoints,
			queue,
			fetch: never.fetch,
			deliver: false,
		});
		const event = eventOf();

		await api(event);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(never.sent).toEqual([]);
		await api.close();

		const worker = endpoint(204);
		const delivering = webhooks({ endpoints, queue, fetch: worker.fetch });
		await until(() => worker.sent.length === 1);
		await delivering.close();
		expect(header(worker.sent[0] as RequestInit, 'webhook-id')).toBe(event.id);
	});

	it('refuses to start without a queue, or with a non-boolean', () => {
		expect(() => webhooks({ endpoints, deliver: false })).toThrow(
			/deliver: false needs a queue/,
		);
		expect(() =>
			webhooks({
				endpoints,
				queue: createMemoryWebhookQueue(),
				deliver: 'no' as unknown as boolean,
			}),
		).toThrow(/deliver is true or false/);
	});
});

describe('redeliver(event, endpointId)', () => {
	it('sends the stored event again to one endpoint with the same webhook-id', async () => {
		const queue = createMemoryWebhookQueue();
		const { sent, fetch } = endpoint(204);
		const other = {
			id: 'search',
			url: `${url}&other`,
			secrets: [secret] as [string],
		};
		const listener = webhooks({
			endpoints: [...endpoints, other],
			queue,
			fetch,
		});
		const event = eventOf();
		await listener(event);
		await until(() => sent.length === 2);

		expect(await listener.redeliver(event, 'crm')).toBe(true);
		await until(() => sent.length === 3);
		await listener.close();

		expect(sent).toHaveLength(3);
		expect(header(sent[2] as RequestInit, 'webhook-id')).toBe(event.id);
	});

	it('answers false while the delivery still waits, true once it is done', async () => {
		const queue = createMemoryWebhookQueue();
		const api = webhooks({
			endpoints,
			queue,
			fetch: endpoint(204).fetch,
			deliver: false,
		});
		const event = eventOf();
		expect(await api.redeliver(event, 'crm')).toBe(true);
		expect(await api.redeliver(event, 'crm')).toBe(false);
		expect(await waitingIn(queue, ['crm'])).toHaveLength(1);
		await api.close();
	});

	it('takes the endpoint from endpoints(event) when it is a function', async () => {
		const queue = createMemoryWebhookQueue();
		const api = webhooks({
			endpoints: () => endpoints,
			queue,
			fetch: endpoint(204).fetch,
			deliver: false,
		});
		expect(await api.redeliver(eventOf(), 'crm')).toBe(true);
		await expect(api.redeliver(eventOf(), 'gone')).rejects.toThrow(
			/no endpoint "gone"/,
		);
		await api.close();
	});

	it('refuses an unknown or a disabled endpoint, and a close', async () => {
		const queue = createMemoryWebhookQueue();
		const off = {
			id: 'off',
			url,
			secrets: [secret] as [string],
			disabled: true,
		};
		const api = webhooks({
			endpoints: [...endpoints, off],
			queue,
			fetch: endpoint(204).fetch,
			deliver: false,
		});
		await expect(api.redeliver(eventOf(), 'nope')).rejects.toThrow(
			/no endpoint "nope"/,
		);
		await expect(api.redeliver(eventOf(), 'off')).rejects.toThrow(
			/endpoint "off" is disabled/,
		);
		await api.close();
		await expect(api.redeliver(eventOf(), 'crm')).rejects.toThrow(/closed/);
	});

	it('is refused without a queue: memory deliveries are not shared', async () => {
		const listener = webhooks({ endpoints, fetch: endpoint(204).fetch });
		await expect(listener.redeliver(eventOf(), 'crm')).rejects.toThrow(
			/needs a queue/,
		);
		await listener.close();
	});
});
