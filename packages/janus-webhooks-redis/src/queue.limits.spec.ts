import { describe, expect, it } from 'bun:test';
import { redisPerFile } from '../test/case';
import { createRedisWebhookQueue } from './queue';
import { at, eventOf, settled } from './queue.fixtures';

// What the caps write beside a delivery's keys, and that it all goes with
// the last delivery; the port's side of them is the conformance suite's.

const { withCase } = redisPerFile();

const ownerOf = (endpoint: string) => endpoint.split(':')[0] ?? endpoint;

describe('createRedisWebhookQueue(), with limits', () => {
	it('refuses a cap that is not a whole number, 1 or more, when the queue is made', () =>
		withCase(async ({ redis }) => {
			for (const options of [{ maxInFlight: 0 }, { maxPending: 1.5 }]) {
				expect(() => createRedisWebhookQueue(redis, options)).toThrow(
					'createRedisWebhookQueue: ',
				);
			}
		}));

	it('writes no key for a cap it was not given', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			const event = eventOf();
			await queue.insertDeliveries(event, ['crm'], at(0));
			await queue.claimDeliveries(['crm'], at(0), at(30_000), 1);

			const keys = (await redis.client.send('KEYS', [
				`${prefix}*`,
			])) as string[];
			expect(keys.sort()).toEqual([
				`${prefix}delivery:${event.id}:user.created:crm`,
				`${prefix}due:crm`,
				`${prefix}endpoints`,
			]);
		}));

	it('claims orphans without writing the cursor when there are none, and says it caps in flight only with maxInFlight', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			expect(queue.capsInFlight).toBe(false);
			expect(
				createRedisWebhookQueue(redis, { maxInFlight: 2 }).capsInFlight,
			).toBe(true);
			await queue.insertDeliveries(eventOf(), ['crm'], at(0));
			// Every endpoint with deliveries is known: nothing is orphaned.
			expect(
				await queue.claimOrphanedDeliveries(['crm'], at(0), at(30_000), 1),
			).toEqual([]);
			expect(await redis.client.send('EXISTS', [`${prefix}cursor`])).toBe(0);
		}));

	it('keeps each claimed delivery in its endpoint’s leased set, moved by an extension, gone at a retry', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix, maxInFlight: 1 });
			const event = eventOf();
			await queue.insertDeliveries(event, ['crm'], at(0));
			const id = `${event.id}:user.created:crm`;
			const leasedUntil = () =>
				redis.client.send('ZSCORE', [`${prefix}leased:crm`, id]);

			const [claimed] = await queue.claimDeliveries(['crm'], at(0), at(30), 5);
			if (claimed === undefined) throw new Error('nothing claimed');
			expect(Number(await leasedUntil())).toBe(at(30).getTime());

			await queue.extendLease(claimed.id, claimed.lease, at(60));
			expect(Number(await leasedUntil())).toBe(at(60).getTime());

			const failed = { status: 500, error: null };
			await queue.scheduleRetry(claimed.id, claimed.lease, at(90), failed);
			expect(await leasedUntil()).toBeNull();
		}));

	it('keeps each endpoint’s group while it has deliveries, and nothing after its last', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, {
				prefix,
				maxInFlight: 2,
				maxPending: 5,
				groupOf: ownerOf,
			});
			await queue.insertDeliveries(eventOf(), ['acme:1', 'acme:2'], at(0));
			const send = (command: string, args: string[]) =>
				redis.client.send(command, args);

			expect(await send('HGETALL', [`${prefix}groups`])).toEqual({
				'acme:1': 'acme',
				'acme:2': 'acme',
			});
			const members = (await send('SMEMBERS', [
				`${prefix}members:acme`,
			])) as string[];
			expect(members.sort()).toEqual(['acme:1', 'acme:2']);

			const claimed = await queue.claimDeliveries(
				['acme:1', 'acme:2'],
				at(0),
				at(30_000),
				5,
			);
			expect(claimed).toHaveLength(2);
			for (const one of claimed) await queue.deleteDelivery(one.id, one.lease);
			expect(await send('KEYS', [`${prefix}*`])).toEqual([]);
		}));

	it('moves an endpoint to the group groupOf names now', () =>
		withCase(async ({ redis, prefix }) => {
			const before = createRedisWebhookQueue(redis, {
				prefix,
				groupOf: () => 'old',
			});
			const after = createRedisWebhookQueue(redis, {
				prefix,
				groupOf: () => 'new',
			});
			await before.insertDeliveries(eventOf(), ['crm'], at(0));
			await after.insertDeliveries(eventOf(), ['crm'], at(0));

			expect(await redis.client.send('HGET', [`${prefix}groups`, 'crm'])).toBe(
				'new',
			);
			expect(await redis.client.send('EXISTS', [`${prefix}members:old`])).toBe(
				0,
			);
		}));

	it('leaves nothing of an insert refused half-way, its groups included', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, {
				prefix,
				groupOf: ownerOf,
			});
			await redis.client.send('SET', [`${prefix}due:b`, 'not a sorted set']);

			const outcome = await settled(
				queue.insertDeliveries(eventOf(), ['a', 'b'], at(0)),
			);
			expect(outcome).toMatchObject({
				error: { name: 'StoreFailure', operation: 'insertDeliveries' },
			});
			expect(await redis.client.send('KEYS', [`${prefix}*`])).toEqual([
				`${prefix}due:b`,
			]);
		}));

	it('refuses, before any I/O, an endpoint groupOf names no group for', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, {
				prefix,
				groupOf: () => '',
			});
			const outcome = await settled(
				queue.insertDeliveries(eventOf(), ['crm'], at(0)),
			);
			expect(outcome).toMatchObject({ error: { name: 'TypeError' } });
			expect(await redis.client.send('KEYS', [`${prefix}*`])).toEqual([]);
		}));

	it('keeps where the last orphan claim began under the prefix, and starts the next after it', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			await queue.insertDeliveries(eventOf(), ['a', 'b'], at(0));
			await queue.insertDeliveries(eventOf(), ['a'], at(0));
			const claim = () =>
				queue.claimOrphanedDeliveries([], at(0), at(30_000), 1);

			expect((await claim()).map((one) => one.endpoint)).toEqual(['a']);
			expect(await redis.client.send('GET', [`${prefix}cursor`])).toBe('a');
			expect((await claim()).map((one) => one.endpoint)).toEqual(['b']);
			expect((await claim()).map((one) => one.endpoint)).toEqual(['a']);
		}));
});
