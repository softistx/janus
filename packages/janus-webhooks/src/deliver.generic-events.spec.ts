import { describe, expect, it } from 'bun:test';
import { type Attempt, webhooks } from './deliver';
import { endpoint, givingUps, secret, until, url } from './deliver.fixtures';
import type { WebhookEvent } from './event-types';
import { createMemoryWebhookQueue } from './queue/memory';
import { keyOf, signedBy } from './signature';

// What webhooks() sends beyond janus's user events: any event of the
// Standard Webhooks shape — an id, a type, a date and a `data`.

const order: WebhookEvent<'order.created', { orderId: string; total: number }> =
	Object.freeze({
		id: 'evt_1',
		type: 'order.created',
		occurredAt: new Date(Date.UTC(2026, 10, 18, 12)),
		data: { orderId: 'o_1', total: 4200 },
	});

describe('webhooks() with an event of any type', () => {
	it('posts { type, timestamp, data }, with the event id as webhook-id, signed', async () => {
		const { sent, fetch } = endpoint(200);
		const listener = webhooks<WebhookEvent>({
			endpoints: [{ url, secrets: [secret] }],
			fetch,
		});

		void listener(order);
		await listener.close();

		const init = sent[0]?.init ?? {};
		const headers = init.headers as Record<string, string>;
		expect(headers['webhook-id']).toBe('evt_1');
		expect(JSON.parse(String(init.body))).toEqual({
			type: 'order.created',
			timestamp: '2026-11-18T12:00:00.000Z',
			data: { orderId: 'o_1', total: 4200 },
		});
		expect(
			signedBy(
				[keyOf(secret, 'test')],
				headers['webhook-signature'] ?? '',
				'evt_1',
				Number(headers['webhook-timestamp']),
				String(init.body),
			),
		).toBe(true);
	});

	it('filters by the endpoint’s types, whatever their names', async () => {
		const { sent, fetch } = endpoint(200);
		const listener = webhooks<WebhookEvent>({
			endpoints: [
				{ id: 'a', url, secrets: [secret], types: ['order.created'] },
				{
					id: 'b',
					url: `${url}&b`,
					secrets: [secret],
					types: ['invoice.paid'],
				},
			],
			fetch,
		});

		void listener(order);
		await listener.close();

		expect(sent).toHaveLength(1);
	});

	it('refuses, at once, an event whose id, type, date or data cannot be sent', () => {
		const listener = webhooks<WebhookEvent>({
			endpoints: [{ url, secrets: [secret] }],
			fetch: endpoint(200).fetch,
		});
		for (const [wrong, message] of [
			[{ id: 'has space' }, 'an event’s id'.replace('’', "'")],
			[{ id: '' }, "an event's id"],
			[{ type: '' }, "an event's type is a name"],
			[{ occurredAt: new Date(Number.NaN) }, 'occurredAt is a valid Date'],
			[{ data: 'text' }, "an event's data is an object"],
			[{ data: [1] }, "an event's data is an object"],
			[{ data: { n: 1n } }, "an event's data is JSON"],
		] as const) {
			expect(() => listener({ ...order, ...wrong } as never)).toThrow(message);
		}
	});

	it('keeps the data as JSON: what the queue holds is what the receiver gets', async () => {
		const queue = createMemoryWebhookQueue();
		const listener = webhooks<WebhookEvent>({
			endpoints: [{ id: 'crm', url, secrets: [secret] }],
			queue,
			fetch: endpoint(500).fetch,
			retries: ['1h'],
		});
		const given = { ...order, data: { at: new Date(0), skipped: undefined } };

		await listener(given as never);
		await listener.close();

		const [held] = await queue.claimDeliveries(
			['crm'],
			new Date(8.64e15),
			new Date(8.64e15),
			10,
		);
		expect(held?.event).toEqual({
			...order,
			data: { at: '1970-01-01T00:00:00.000Z' },
		});
	});
});

describe('webhooks({ onAttempt })', () => {
	it('reports each request: status, duration, and whether another follows', async () => {
		const { fetch } = endpoint(500, 204);
		const attempts: Attempt<WebhookEvent>[] = [];
		const listener = webhooks<WebhookEvent>({
			endpoints: [{ id: 'crm', url, secrets: [secret] }],
			retries: ['5ms'],
			fetch,
			onAttempt: (one) => {
				attempts.push(one);
			},
		});

		void listener(order);
		await until(() => attempts.length === 2);
		await listener.close();

		expect(
			attempts.map((one) => [
				one.attempt,
				one.status,
				one.delivered,
				one.willRetry,
			]),
		).toEqual([
			[1, 500, false, true],
			[2, 204, true, false],
		]);
		expect(attempts[0]).toMatchObject({ endpoint: 'crm', url, error: null });
		expect(attempts[0]?.event.id).toBe('evt_1');
		expect(attempts[0]?.durationMs).toBeGreaterThanOrEqual(0);
	});

	it('reports a failure by its name, and the last one as not retried next to onGivingUp', async () => {
		const { fetch } = endpoint('throw');
		const attempts: Attempt<WebhookEvent>[] = [];
		const gaveUp = givingUps();
		const listener = webhooks<WebhookEvent>({
			endpoints: [{ url, secrets: [secret] }],
			retries: [],
			fetch,
			onAttempt: (one) => {
				attempts.push(one);
			},
			onGivingUp: gaveUp.onGivingUp as never,
		});

		void listener(order);
		await listener.close();

		expect(attempts).toHaveLength(1);
		expect(attempts[0]).toMatchObject({
			status: null,
			error: 'TypeError',
			willRetry: false,
			delivered: false,
		});
		expect(gaveUp.given).toHaveLength(1);
	});

	it('changes nothing when the hook throws: the delivery goes on, a warning says so', async () => {
		const { sent, fetch } = endpoint(200);
		const warnings: (Error & { code?: string })[] = [];
		const onWarning = (warning: Error) => warnings.push(warning);
		process.on('warning', onWarning);
		const listener = webhooks<WebhookEvent>({
			endpoints: [{ url, secrets: [secret] }],
			fetch,
			onAttempt: () => {
				throw new Error('boom');
			},
		});

		void listener(order);
		await listener.close();
		await new Promise((resolve) => setTimeout(resolve, 5));
		process.off('warning', onWarning);

		expect(sent).toHaveLength(1);
		expect(warnings.map((one) => one.code)).toContain(
			'JANUS_WEBHOOK_REPORT_FAILED',
		);
	});
});
