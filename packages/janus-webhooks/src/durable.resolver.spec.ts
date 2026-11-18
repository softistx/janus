import { describe, expect, it } from 'bun:test';
import { webhooks } from './deliver';
import {
	givingUps,
	pause,
	until,
	url,
	watchWarnings,
} from './durable.fixtures';
import type { WebhookEvent } from './event-types';
import { createMemoryWebhookQueue } from './queue/memory';
import { keyOf, mintWebhookSecret, signedBy } from './signature';

// webhooks({ endpoints: (event) => … }): many tenants on one queue, the
// endpoint resolved when the event is sent and at each attempt.

const warnings = watchWarnings();
type Tenant = {
	url: string;
	secrets: [string, ...string[]];
	disabled?: boolean;
};

const eventFor = (tenant: string, id = `evt_${tenant}`): WebhookEvent => ({
	id,
	type: 'order.created',
	occurredAt: new Date(Date.UTC(2026, 10, 18)),
	data: { tenant },
});

/** A fetch recording each request, and answering with the next status of `answers`. */
function recorder(...answers: number[]) {
	const sent: { url: string; init: RequestInit }[] = [];
	const fetch = (async (target: string, init: RequestInit) => {
		sent.push({ url: target, init });
		return new Response(null, {
			status: answers[Math.min(sent.length, answers.length) - 1] ?? 200,
		});
	}) as unknown as typeof globalThis.fetch;
	return { sent, fetch };
}

describe('webhooks({ endpoints: (event) => … })', () => {
	it('sends each event to the endpoints the function returns for it', async () => {
		const tenants = new Map<string, Tenant>([
			[
				'acme',
				{
					url: 'https://acme.example.test/hook',
					secrets: [mintWebhookSecret()],
				},
			],
			[
				'globex',
				{
					url: 'https://globex.example.test/hook',
					secrets: [mintWebhookSecret()],
				},
			],
		]);
		const { sent, fetch } = recorder(200);
		const listener = webhooks<WebhookEvent>({
			endpoints: (event) => {
				const tenant = tenants.get(
					String((event.data as { tenant: string }).tenant),
				);
				return tenant === undefined
					? []
					: [{ id: `t-${event.data['tenant']}`, ...tenant }];
			},
			queue: createMemoryWebhookQueue(),
			poll: '5ms',
			fetch,
		});

		await listener(eventFor('acme'));
		await listener(eventFor('globex'));
		await listener(eventFor('nobody'));
		await until(() => sent.length === 2);
		await listener.close();

		expect(sent.map((one) => one.url).sort()).toEqual([
			'https://acme.example.test/hook',
			'https://globex.example.test/hook',
		]);
	});

	it('answers a promise even without a queue, and rejects what is not endpoints', async () => {
		const listener = webhooks<WebhookEvent>({
			endpoints: () => [{ url, secrets: [mintWebhookSecret()] }],
			fetch: recorder(200).fetch,
		});
		await expect(listener(eventFor('a'))).rejects.toThrow(
			'an endpoint that endpoints(event) returns needs an id',
		);
		const bad = webhooks<WebhookEvent>({
			endpoints: (() => 'nope') as never,
			fetch: recorder(200).fetch,
		});
		await expect(bad(eventFor('a'))).rejects.toThrow(
			'endpoints(event) returns a list of endpoints',
		);
		await listener.close();
		await bad.close();
	});

	it('resolves the endpoint again at each retry: a rotated secret signs it', async () => {
		let secrets: [string, ...string[]] = [mintWebhookSecret()];
		const first = secrets[0];
		const { sent, fetch } = recorder(500, 200);
		const listener = webhooks<WebhookEvent>({
			endpoints: () => [{ id: 'acme', url, secrets }],
			queue: createMemoryWebhookQueue(),
			retries: ['60ms'],
			poll: '5ms',
			fetch,
		});

		await listener(eventFor('acme'));
		await until(() => sent.length === 1);
		const next = mintWebhookSecret();
		secrets = [next];
		await until(() => sent.length === 2);
		await listener.close();

		const signedWith = (n: number, secret: string) => {
			const headers = sent[n]?.init.headers as Record<string, string>;
			return signedBy(
				[keyOf(secret, 'test')],
				headers['webhook-signature'] ?? '',
				'evt_acme',
				Number(headers['webhook-timestamp']),
				String(sent[n]?.init.body),
			);
		};
		expect(signedWith(0, first)).toBe(true);
		expect(signedWith(1, next)).toBe(true);
		expect(signedWith(1, first)).toBe(false);
	});

	it('gives up as endpointRemoved a delivery whose endpoint was disabled, and sends nothing more', async () => {
		let disabled = false;
		const { sent, fetch } = recorder(500);
		const gaveUp = givingUps();
		const listener = webhooks<WebhookEvent>({
			endpoints: () => [
				{ id: 'acme', url, secrets: [mintWebhookSecret()], disabled },
			],
			queue: createMemoryWebhookQueue(),
			retries: ['40ms'],
			poll: '5ms',
			fetch,
			onGivingUp: gaveUp.onGivingUp as never,
		});

		await listener(eventFor('acme'));
		await until(() => sent.length === 1);
		disabled = true;
		await until(() => gaveUp.given.length === 1);
		await pause(60);
		await listener.close();

		expect(sent).toHaveLength(1);
		expect(gaveUp.given[0]?.[1]).toMatchObject({
			why: 'endpointRemoved',
			status: 500,
		});
		expect(gaveUp.given[0]?.[0]).toMatchObject({
			endpoint: 'acme',
			url,
			attempts: 1,
		});
	});

	it('does not send to an endpoint disabled when the event comes', async () => {
		const { sent, fetch } = recorder(200);
		const listener = webhooks<WebhookEvent>({
			endpoints: () => [
				{ id: 'off', url, secrets: [mintWebhookSecret()], disabled: true },
			],
			queue: createMemoryWebhookQueue(),
			fetch,
		});

		await listener(eventFor('acme'));
		await listener.close();

		expect(sent).toEqual([]);
	});

	it('retries a delivery when the function fails, instead of losing it', async () => {
		let down = false;
		const { sent, fetch } = recorder(500, 200);
		const listener = webhooks<WebhookEvent>({
			endpoints: () => {
				if (down) throw new Error('tenant database down');
				return [{ id: 'acme', url, secrets: [mintWebhookSecret()] }];
			},
			queue: createMemoryWebhookQueue(),
			retries: Array.from({ length: 12 }, () => '30ms'),
			poll: '5ms',
			fetch,
		});

		await listener(eventFor('acme'));
		await until(() => sent.length === 1);
		down = true;
		await pause(80);
		down = false;
		await until(() => sent.length === 2);
		await listener.close();

		expect(
			warnings.some((one) => one.code === 'JANUS_WEBHOOK_RESOLVE_FAILED'),
		).toBe(true);
	});

	it('is shared by two processes on one queue: the second sends what the first left', async () => {
		const queue = createMemoryWebhookQueue();
		const options = {
			endpoints: () => [
				{ id: 'acme', url, secrets: [mintWebhookSecret()] as [string] },
			],
			queue,
			retries: ['20ms'],
			poll: '5ms',
		} as const;
		const first = recorder(500);
		const a = webhooks<WebhookEvent>({ ...options, fetch: first.fetch });
		await a(eventFor('acme'));
		await until(() => first.sent.length === 1);
		await a.close();

		const second = recorder(200);
		const b = webhooks<WebhookEvent>({ ...options, fetch: second.fetch });
		await until(() => second.sent.length === 1);
		await b.close();
	});
});
