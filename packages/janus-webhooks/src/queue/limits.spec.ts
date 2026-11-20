import { describe, expect, it } from 'bun:test';
import { eventOf } from '../conformance/fixtures';
import { readWebhookQueueLimits } from './limits';
import { createMemoryWebhookQueue } from './memory';

/** The warnings emitted while `run` runs, as `[code, message]`. */
async function warningsOf(run: () => Promise<unknown>) {
	const seen: [string | undefined, string][] = [];
	const listen = (warning: Error & { code?: string }) => {
		seen.push([warning.code, warning.message]);
	};
	process.on('warning', listen);
	try {
		await run();
		await new Promise((resolve) => setTimeout(resolve, 0));
	} finally {
		process.off('warning', listen);
	}
	return seen;
}

describe('readWebhookQueueLimits()', () => {
	it('caps nothing when given no limits', () => {
		const caps = readWebhookQueueLimits(undefined, 'q');
		expect([caps.maxInFlight, caps.maxPending, caps.groupOf('a')]).toEqual([
			null,
			null,
			null,
		]);
	});

	for (const name of ['maxInFlight', 'maxPending'] as const) {
		for (const cap of [0, -1, 1.5, Number.NaN, '2']) {
			it(`refuses a ${name} of ${JSON.stringify(cap)} as wiring`, () => {
				expect(() =>
					readWebhookQueueLimits({ [name]: cap as number }, 'q'),
				).toThrow(
					new TypeError(
						`q: ${name} is a whole number of deliveries, 1 or more`,
					),
				);
			});
		}
	}

	it('refuses a groupOf or an onRefused that is not a function', () => {
		expect(() =>
			readWebhookQueueLimits({ groupOf: 'tenant' as never }, 'q'),
		).toThrow(new TypeError('q: groupOf is a function'));
		expect(() =>
			readWebhookQueueLimits({ onRefused: true as never }, 'q'),
		).toThrow(new TypeError('q: onRefused is a function'));
	});
});

describe('createMemoryWebhookQueue(limits)', () => {
	it('inserts nothing when groupOf answers no group for one endpoint', async () => {
		const queue = createMemoryWebhookQueue({
			groupOf: (endpoint) => (endpoint === 'b' ? '' : 'g'),
		});
		const inserting = queue.insertDeliveries(eventOf(), ['a', 'b'], new Date());
		await expect(inserting).rejects.toThrow(
			'createMemoryWebhookQueue: groupOf answers a non-empty string for every endpoint',
		);
		expect(
			await queue.claimDeliveries(['a', 'b'], new Date(), new Date(), 10),
		).toEqual([]);
	});

	it('warns JANUS_WEBHOOK_REFUSED for a refused delivery when there is no onRefused', async () => {
		const queue = createMemoryWebhookQueue({ maxPending: 1 });
		await queue.insertDeliveries(eventOf(), ['crm'], new Date());
		const event = eventOf();
		expect(
			await warningsOf(() =>
				queue.insertDeliveries(event, ['crm'], new Date()),
			),
		).toEqual([
			[
				'JANUS_WEBHOOK_REFUSED',
				`webhooks: the queue refused user.created ${event.id} to endpoint crm: 1 deliveries already wait (maxPending)`,
			],
		]);
	});

	it('warns, and still answers the insert, when onRefused throws', async () => {
		const queue = createMemoryWebhookQueue({
			maxPending: 1,
			onRefused: () => {
				throw new RangeError('no');
			},
		});
		await queue.insertDeliveries(eventOf(), ['crm'], new Date());
		const event = eventOf();
		let answer: number | undefined;
		const warnings = await warningsOf(async () => {
			answer = await queue.insertDeliveries(event, ['crm', 'erp'], new Date());
		});
		expect(answer).toBe(1);
		expect(warnings).toEqual([
			[
				'JANUS_WEBHOOK_REPORT_FAILED',
				`webhooks: onRefused failed on user.created ${event.id}: RangeError`,
			],
		]);
	});
});
